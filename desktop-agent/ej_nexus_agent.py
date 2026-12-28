#!/usr/bin/env python3
"""EJ Nexus desktop companion. Python 3.10+, standard library only.

Run:
  python ej_nexus_agent.py device-link.json

The JSON file is exported by EJ Nexus after linking this computer. Keep it private:
it contains a device secret that grants this computer access to its command queue.
"""
import base64, hmac, json, os, platform, secrets, subprocess, sys, time, urllib.request, urllib.error, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

POLL_SECONDS = 3
MAX_RESPONSE = 1024 * 1024

def request(base, anon_key, body):
    raw = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(
        base.rstrip("/") + "/functions/v1/ej-device-link",
        data=raw,
        headers={"Content-Type": "application/json", "apikey": anon_key},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as response:
        data = response.read(MAX_RESPONSE)
    return json.loads(data.decode("utf-8"))

def launch_approved(app):
    system = platform.system()
    commands = {
        "Windows": {
            "calculator": ["calc.exe"],
            "text_editor": ["notepad.exe"],
            "file_manager": ["explorer.exe"],
        },
        "Darwin": {
            "calculator": ["open", "-a", "Calculator"],
            "text_editor": ["open", "-a", "TextEdit"],
            "file_manager": ["open", "-a", "Finder"],
        },
        "Linux": {
            "calculator": ["gnome-calculator"],
            "text_editor": ["gedit"],
            "file_manager": ["xdg-open", os.path.expanduser("~")],
        },
    }
    command = commands.get(system, {}).get(app)
    if not command:
        raise RuntimeError("This approved app is not configured for this operating system.")
    subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def notify(title, message):
    system = platform.system()
    if system == "Darwin":
        safe = lambda value: str(value).replace("\\", "\\\\").replace('"', '\\"').replace("\r", " ").replace("\n", " ")
        script = f'display notification "{safe(message)}" with title "{safe(title)}"'
        subprocess.run(["osascript", "-e", script], check=False, timeout=8)
    elif system == "Linux":
        subprocess.run(["notify-send", title[:80], message[:240]],
                       check=False, timeout=8)
    elif system == "Windows":
        # Base64 keeps notification text from being interpreted as PowerShell code.
        title_b64 = base64.b64encode(title[:80].encode("utf-8")).decode("ascii")
        message_b64 = base64.b64encode(message[:240].encode("utf-8")).decode("ascii")
        ps = (
            'Add-Type -AssemblyName PresentationFramework; '
            "$t=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + title_b64 + "')); "
            "$m=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + message_b64 + "')); "
            '[System.Windows.MessageBox]::Show($m,$t)'
        )
        subprocess.Popen(["powershell", "-NoProfile", "-Command", ps],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def execute(command):
    kind = command.get("command_type")
    payload = command.get("payload") or {}
    if kind == "ping":
        return "Desktop companion is online."
    if kind == "open_url":
        url = str(payload.get("url", ""))
        parsed = urlsplit(url)
        if parsed.scheme not in ("https", "http") or not parsed.hostname:
            raise RuntimeError("Only valid HTTP and HTTPS links are allowed.")
        webbrowser.open(url, new=2)
        return "Opened link in the default browser."
    if kind == "launch_app":
        app = str(payload.get("app", ""))
        if app not in ("calculator", "text_editor", "file_manager"):
            raise RuntimeError("Application is not on the approved list.")
        launch_approved(app)
        return "Launch request sent: " + app
    if kind == "show_notification":
        notify(str(payload.get("title", "EJ Nexus")),
               str(payload.get("message", "")))
        return "Notification requested."
    if kind == "system_info":
        return json.dumps({"os": platform.system(), "release": platform.release(),
                           "machine": platform.machine(), "python": platform.python_version()})
    raise RuntimeError("Unsupported command.")


LOCAL_BRIDGE_HOST = "127.0.0.1"
LOCAL_BRIDGE_PORT = 8765
LOCAL_ALLOWED_ORIGIN = "https://princejoseph2814.github.io"
LOCAL_COMMANDS = {"ping", "system_info", "open_url", "launch_app", "show_notification"}

class LocalBridgeHandler(BaseHTTPRequestHandler):
    server_version = "EJNexusLocalPilot/1.0"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print("[local-pilot]", fmt % args)

    def _origin_ok(self):
        return self.headers.get("Origin", "") == LOCAL_ALLOWED_ORIGIN

    def _host_ok(self):
        return self.headers.get("Host", "") in (
            f"{LOCAL_BRIDGE_HOST}:{LOCAL_BRIDGE_PORT}",
            f"localhost:{LOCAL_BRIDGE_PORT}",
        )

    def _send(self, status, payload):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        if self._origin_ok():
            self.send_header("Access-Control-Allow-Origin", LOCAL_ALLOWED_ORIGIN)
            self.send_header("Vary", "Origin")
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _authorized(self):
        supplied = self.headers.get("Authorization", "")
        expected = "Bearer " + self.server.bridge_token
        return hmac.compare_digest(supplied, expected)

    def do_OPTIONS(self):
        if not self._origin_ok() or not self._host_ok():
            self._send(403, {"ok": False, "error": "This website origin is not allowed."})
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", LOCAL_ALLOWED_ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Access-Control-Max-Age", "300")
        self.send_header("Vary", "Origin")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        if self.path != "/health" or not self._origin_ok() or not self._host_ok():
            self._send(403, {"ok": False, "error": "Local Pilot request rejected."})
            return
        if not self._authorized():
            self._send(401, {"ok": False, "error": "Local Pilot pairing token is incorrect."})
            return
        self._send(200, {"ok": True, "mode": "local", "capabilities": sorted(LOCAL_COMMANDS)})

    def do_POST(self):
        if self.path != "/command" or not self._origin_ok() or not self._host_ok():
            self._send(403, {"ok": False, "error": "Local Pilot request rejected."})
            return
        if not self._authorized():
            self._send(401, {"ok": False, "error": "Local Pilot pairing token is incorrect."})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size <= 0 or size > 32768:
                raise ValueError("Request size is invalid.")
            payload = json.loads(self.rfile.read(size).decode("utf-8"))
            kind = str(payload.get("command_type", ""))
            if kind not in LOCAL_COMMANDS:
                raise ValueError("That Pilot action is not on the local allowlist.")
            result = execute({"command_type": kind, "payload": payload.get("payload") or {}})
            self._send(200, {"ok": True, "result": result})
        except Exception as exc:
            self._send(400, {"ok": False, "error": str(exc)[:240]})

def run_local_bridge():
    token = secrets.token_urlsafe(32)
    server = ThreadingHTTPServer((LOCAL_BRIDGE_HOST, LOCAL_BRIDGE_PORT), LocalBridgeHandler)
    server.daemon_threads = True
    server.bridge_token = token
    print("EJ Nexus LOCAL Pilot is running on this computer.")
    print("Keep this terminal open while using offline Pilot.")
    print("Paste this one-time session token into EJ Nexus Settings → Offline Pilot:")
    print(token)
    print("Local-only allowlist:", ", ".join(sorted(LOCAL_COMMANDS)))
    print("No cloud polling, remote shell, arbitrary file access, keyboard injection or purchases.")
    try:
        server.serve_forever(poll_interval=0.5)
    except KeyboardInterrupt:
        print("\\nEJ Nexus LOCAL Pilot stopped.")
    finally:
        server.server_close()
    return 0


LOCAL_PILOT_ORIGINS = {"https://princejoseph2814.github.io", "http://localhost", "http://127.0.0.1"}
def start_local_pilot():
    token_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ej-nexus-local-pilot.token")
    try:
        with open(token_path, "r", encoding="utf-8") as f:
            token = f.read().strip()
    except OSError:
        token = secrets.token_urlsafe(32)
        fd = os.open(token_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(token)
    if len(token) < 32: raise RuntimeError("Invalid local Pilot token file.")
    class Handler(BaseHTTPRequestHandler):
        def send_json(self, status, data, origin=""):
            self.send_response(status); self.send_header("Content-Type","application/json")
            self.send_header("Cache-Control","no-store")
            if origin in LOCAL_PILOT_ORIGINS:
                self.send_header("Access-Control-Allow-Origin",origin); self.send_header("Vary","Origin")
                self.send_header("Access-Control-Allow-Headers","Authorization, Content-Type")
                self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS")
            self.end_headers(); self.wfile.write(json.dumps(data).encode())
        def do_OPTIONS(self):
            o=self.headers.get("Origin","")
            self.send_json(204,{},o) if o in LOCAL_PILOT_ORIGINS else self.send_json(403,{"error":"Origin denied."})
        def do_GET(self):
            o=self.headers.get("Origin","")
            if self.path!="/health" or o not in LOCAL_PILOT_ORIGINS: return self.send_json(403,{"error":"Origin or path denied."},o)
            self.send_json(200,{"ok":True,"mode":"local-only"},o)
        def do_POST(self):
            o=self.headers.get("Origin","")
            if o not in LOCAL_PILOT_ORIGINS: return self.send_json(403,{"error":"Origin denied."})
            if not secrets.compare_digest(self.headers.get("Authorization",""),"Bearer "+token): return self.send_json(401,{"error":"Invalid local token."},o)
            if self.path!="/command": return self.send_json(404,{"error":"Unknown endpoint."},o)
            try:
                n=int(self.headers.get("Content-Length","0"))
                if n<2 or n>8192: raise ValueError("Invalid request size.")
                body=json.loads(self.rfile.read(n).decode())
                if body.get("command_type") not in ("ping","system_info","launch_app","open_url","show_notification"): raise RuntimeError("Command is not allowlisted.")
                self.send_json(200,{"ok":True,"result":execute(body)},o)
            except Exception as e: self.send_json(400,{"ok":False,"error":str(e)[:300]},o)
        def log_message(self,fmt,*args): print("[Local Pilot]",fmt%args)
    server=ThreadingHTTPServer(("127.0.0.1",8765),Handler); server.daemon_threads=True
    threading.Thread(target=server.serve_forever,daemon=True).start()
    print("Local Pilot listening on 127.0.0.1:8765. Paste this token into EJ Nexus Settings → Laptop Pilot:")
    print(token); print("Keep ej-nexus-local-pilot.token private. Stop the companion to disable local control.")
    return server

def main():
    if len(sys.argv) == 2 and sys.argv[1] == "--local":
        return run_local_bridge()
    if len(sys.argv) != 2:
        print("Usage: python ej_nexus_agent.py device-link.json")
        print("   or: python ej_nexus_agent.py --local")
        return 2
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        config = json.load(f)
    base = str(config["supabase_url"])
    key = str(config["anon_key"])
    device_id = str(config["device_id"])
    secret = str(config["device_secret"])
    if not (base.startswith("https://") and device_id and len(secret) >= 32):
        raise SystemExit("Invalid or incomplete EJ Nexus device configuration.")
    print("EJ Nexus companion is running. Press Ctrl+C to stop.")
    start_local_pilot()
    while True:
        try:
            result = request(base, key, {"action":"poll", "deviceId":device_id,
                                         "deviceSecret":secret,
                                         "capabilities":["open_url","show_notification","ping","launch_app","system_info"]})
            for item in result.get("commands", []):
                status, message = "completed", "Done"
                try:
                    message = execute(item)
                    print("Completed:", item.get("command_type"), message)
                except Exception as exc:
                    status, message = "failed", str(exc)[:500]
                    print("Command failed:", message)
                request(base, key, {"action":"ack", "deviceId":device_id,
                                    "deviceSecret":secret, "commandId":item.get("id"),
                                    "status":status, "result":message})
        except KeyboardInterrupt:
            print("\nEJ Nexus companion stopped.")
            return 0
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403, 404):
                print("This device was unlinked or its authorization expired. Link it again in EJ Nexus.")
                return 1
            print("Server issue; retrying:", str(exc)[:180])
        except (urllib.error.URLError, TimeoutError, ValueError) as exc:
            print("Connection issue; retrying:", str(exc)[:180])
        time.sleep(POLL_SECONDS)

if __name__ == "__main__":
    raise SystemExit(main())
