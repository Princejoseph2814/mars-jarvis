#!/usr/bin/env python3
"""Fast safety checks for the EJ Nexus static PWA."""
from __future__ import annotations

import json
import re
import subprocess
import tempfile
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class InlineScripts(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.capture = False
        self.external = False
        self.current: list[str] = []
        self.scripts: list[str] = []

    def handle_starttag(self, tag, attrs):
        if tag.lower() != "script":
            return
        attrs = dict(attrs)
        self.external = bool(attrs.get("src"))
        self.capture = not self.external
        self.current = []

    def handle_data(self, data):
        if self.capture:
            self.current.append(data)

    def handle_endtag(self, tag):
        if tag.lower() == "script" and self.capture:
            source = "".join(self.current).strip()
            if source:
                self.scripts.append(source)
            self.capture = False
            self.current = []


def check_js(source: str, label: str) -> None:
    with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8") as handle:
        handle.write(source)
        handle.flush()
        result = subprocess.run(
            ["node", "--check", handle.name],
            text=True,
            capture_output=True,
            check=False,
        )
    if result.returncode:
        raise SystemExit(f"JavaScript syntax check failed ({label}):\n{result.stderr}")
    print(f"PASS JavaScript syntax: {label}")


def main() -> None:
    html_path = ROOT / "index.html"
    parser = InlineScripts()
    parser.feed(html_path.read_text(encoding="utf-8"))
    if not parser.scripts:
        raise SystemExit("No inline JavaScript blocks were found in index.html")
    for index, source in enumerate(parser.scripts, start=1):
        check_js(source, f"index.html inline script #{index}")

    check_js((ROOT / "sw.js").read_text(encoding="utf-8"), "sw.js")

    with (ROOT / "manifest.webmanifest").open(encoding="utf-8") as handle:
        manifest = json.load(handle)
    if manifest.get("name") != "EJ Nexus":
        raise SystemExit("manifest.webmanifest has an unexpected app name")
    print(f"PASS manifest JSON: {manifest['name']}")

    app_source = html_path.read_text(encoding="utf-8")
    privacy_source = (ROOT / "privacy.html").read_text(encoding="utf-8")
    if "Desktop chat: Enter sends" in app_source:
        raise SystemExit("Desktop chat must keep Enter as a newline, not send.")
    if 'sendButton?.click();' in app_source and 'chatInput?.addEventListener("keydown"' in app_source:
        raise SystemExit("A chat key handler still appears to send on Enter.")
    if 'x.key=localStorage.getItem("mj_key")' in app_source or 'key:localStorage.getItem("mj_key")' in app_source:
        raise SystemExit("Legacy provider keys must not be copied into per-account browser storage.")
    if "Ordinary frontend AI requests still use the Gemini key configured in the browser." in privacy_source:
        raise SystemExit("Privacy notice still contains the obsolete browser-key description.")
    if "Ordinary AI requests are sent to the EJ Nexus Supabase Edge Function gateway." not in privacy_source:
        raise SystemExit("Privacy notice is missing the current shared AI gateway description.")
    if 'window.ejNexusOfflineAIEligible=()=>isLaptopDevice()' not in app_source:
        raise SystemExit("Offline AI must be gated by explicit laptop classification and a supported wide viewport.")
    if 'typeKey="ej_device_type"' not in app_source or 'localStorage.setItem(typeKey,type)' not in app_source:
        raise SystemExit("Device type must be stored separately from the wide-screen layout class.")
    for device in ("phone", "laptop", "tablet", "desktop", "tv"):
        if f'id="wDevice{device.title()}"' not in app_source:
            raise SystemExit(f"Missing onboarding device choice: {device}")
    if '<script src="./assets/ej-offline-ai.js" defer></script>' not in app_source:
        raise SystemExit("Laptop Offline AI controller must be loaded from the same-origin app shell.")
    offline_source = (ROOT / "assets" / "ej-offline-ai.js")
    worker_source = (ROOT / "scripts" / "offline-ai.worker.js")
    if not offline_source.exists() or not worker_source.exists():
        raise SystemExit("Offline AI controller and worker source must both exist.")
    if 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC' not in worker_source.read_text(encoding="utf-8"):
        raise SystemExit("The approved lightweight local model ID is missing.")
    offline_controller = offline_source.read_text(encoding="utf-8")
    if 'localStorage.getItem("ej_device_type")==="laptop"' not in offline_controller or 'card.hidden=!allowed' not in offline_controller:
        raise SystemExit("Offline AI controls must be hidden unless the explicit device profile is Laptop.")
    if 'new Worker(workerUrl,{type:"module"' not in offline_controller:
        raise SystemExit("Offline inference must run in a worker, not on the UI thread.")
    if "OFFLINE LIMITATION" not in app_source or 'if(offlineMode||!navigator.onLine)' not in app_source:
        raise SystemExit("Chat must route to the local model when Offline AI is enabled or the browser is offline.")
    if "Offline AI" not in privacy_source or "processed locally on that laptop" not in privacy_source:
        raise SystemExit("Privacy notice must explain local-only prompt processing.")
    print("PASS Offline AI laptop-only eligibility, controller and model configuration.")
    service_worker = (ROOT / "sw.js").read_text(encoding="utf-8")
    cache_match = re.search(r'const CACHE_NAME = "ej-nexus-shell-v(\d+)";', service_worker)
    if not cache_match or int(cache_match.group(1)) < 1:
        raise SystemExit("Service-worker cache name must contain a positive version number.")
    print("PASS desktop chat newline, provider-key cleanup, privacy notice and cache checks.")
    print(f"Validated {len(parser.scripts)} inline JavaScript block(s).")


if __name__ == "__main__":
    main()
