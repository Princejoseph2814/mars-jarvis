#!/usr/bin/env python3
"""EJ Nexus desktop companion. Python 3.10+, standard library only.

Run:
  python ej_nexus_agent.py device-link.json

The JSON file is exported by EJ Nexus after linking this computer. Keep it private:
it contains a device secret that grants this computer access to its command queue.
"""
import base64, json, os, platform, subprocess, sys, time, urllib.request, urllib.error, webbrowser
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

def main():
    if len(sys.argv) != 2:
        print("Usage: python ej_nexus_agent.py device-link.json")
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
