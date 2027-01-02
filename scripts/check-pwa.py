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
    if 'window.ejNexusOfflineAIEligible=()=>isLaptopDevice()||isMobileOfflineDevice()' not in app_source:
        raise SystemExit("Offline AI must be gated by a supported laptop or capable phone profile.")
    if 'typeKey="ej_device_type"' not in app_source or 'localStorage.setItem(typeKey,type)' not in app_source:
        raise SystemExit("Device type must be stored separately from the wide-screen layout class.")
    for device in ("phone", "laptop", "tablet", "desktop", "tv"):
        if f'id="wDevice{device.title()}"' not in app_source:
            raise SystemExit(f"Missing onboarding device choice: {device}")
    print("PASS Offline AI laptop and supported-phone eligibility with explicit device classification.")
    for model_id in ("Qwen2.5-0.5B-Instruct-q4f16_1-MLC", "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", "Qwen2.5-3B-Instruct-q4f16_1-MLC"):
        if model_id not in app_source:
            raise SystemExit(f"Missing supported laptop Offline AI model: {model_id}")
    if 'id="ejOfflineAIModel"' not in app_source or 'localStorage.setItem(EJ_OFFLINE_MODEL_KEY,next)' not in app_source:
        raise SystemExit("Laptop Offline AI needs a persistent local model selector.")
    if 'if(!navigator.onLine){' not in app_source or 'ejOfflineEligible()' not in app_source:
        raise SystemExit("Offline chat must use the local model only when disconnected and eligible.")
    if 'id="ejOfflineAISettings"' not in app_source or 'id="ejOfflineAIDownload"' not in app_source:
        raise SystemExit("Laptop Offline AI needs an explicit model preparation control.")
    if not re.search(r'const CACHE_NAME = "ej-nexus-shell-v\d+";', (ROOT / "sw.js").read_text(encoding="utf-8")):
        raise SystemExit("Service worker cache must be versioned for the Offline AI module cache.")
    worker_source = (ROOT / "sw.js").read_text(encoding="utf-8")
    if 'url.pathname.startsWith("/mlc-ai/binary-mlc-llm-libs/")' not in worker_source:
        raise SystemExit("The WebLLM WASM runtime must be cached for offline reloads.")
    if 'window.ejNexusOfflineAIEligible=()=>isLaptopDevice()||isMobileOfflineDevice()' not in app_source or 'ejOfflineLooksMobile' not in app_source or 'navigator.deviceMemory' not in app_source:
        raise SystemExit("Offline AI must permit only explicitly classified laptops or sufficiently capable WebGPU phones.")
    for required in ('id="ejOfflinePilotSettings"', 'id="ejOfflineVoiceSettings"', "processLocally=true", "http://127.0.0.1:8765", "EJ_LOCAL_PILOT_TOKEN_KEY"):
        if required not in app_source:
            raise SystemExit(f"Missing laptop offline Pilot / voice safeguard: {required}")
    if 'if(!navigator.onLine){try{diag("Offline voice: Kokoro Daniel")' not in app_source:
        raise SystemExit("Voice output must prefer local Kokoro only when the device is offline.")
    if 'window.ejNexusOfflineAI.prepare()' not in app_source:
        raise SystemExit("Offline voice must load a previously cached local model before microphone capture.")
    print("PASS supported-device Offline AI, laptop-only local Pilot and on-device voice routes.")
    if '$("nxMenu").addEventListener("click",function(e){e.preventDefault();document.body.dataset.nxMenuClicked="1";appClassic();if(typeof window.ejNexusOpenMenu==="function")window.ejNexusOpenMenu();else{var m=$("menuToggle");if(m)m.click()}})' not in app_source:
        raise SystemExit("The Orb Classic view control must restore the classic navigation layout.")
    print("PASS Orb Classic view restores classic navigation.")
    if '#ejIntro.done{opacity:0;visibility:hidden;pointer-events:none!important}' not in app_source:
        raise SystemExit("The completed intro overlay must not intercept clicks.")
    print("PASS completed intro overlay is non-interactive.")
    for required in ("function ejRankAgentMemoriesForQuery", "window.ejRankAgentMemoriesForQuery=ejRankAgentMemoriesForQuery", "RELEVANT LONG-TERM MEMORY", "TRUTHFULNESS, UNCERTAINTY AND FAIRNESS RULES", "I don't know", "newest explicit correction"):
        if required not in app_source:
            raise SystemExit(f"Missing long-term memory / truthfulness safeguard: {required}")
    if "i want ej nexus to" not in app_source or "i prefer" not in app_source:
        raise SystemExit("Durable user-stated project preferences must be eligible for memory capture.")
    print("PASS relevance-ranked memory, durable preference capture, uncertainty and fairness instructions.")
    offline_start = app_source.find("async function ejGenerateOfflineChatReply")
    offline_end = app_source.find("/* ---------- Laptop-only local Pilot bridge ---------- */", offline_start)
    offline_prompt = app_source[offline_start:offline_end]
    for required in ("Saved local memory", "TRUTHFULNESS:", "FAIRNESS:", "If you do not know, say I don't know"):
        if required not in offline_prompt:
            raise SystemExit(f"Offline AI is missing a memory / truthfulness safeguard: {required}")
    print("PASS offline AI uses relevant local memories and explicit uncertainty / fairness rules.")
    for required in ("ej_nexus_local_memories", "ej_pending_agent_memories", "function ejSyncPendingAgentMemories", "window.addEventListener(\"online\""):
        if required not in app_source:
            raise SystemExit(f"Offline long-term memory persistence / sync is missing: {required}")
    print("PASS local long-term memory persists offline and queues cloud sync for reconnection.")
    for required in ("function ejQueueAgentMemory", "LOCAL · NOT SYNCED", "Offline: showing memories stored on this device", "setTimeout(()=>ejSyncPendingAgentMemories"):
        if required not in app_source:
            raise SystemExit(f"Local memory management / reconnect behavior is missing: {required}")
    print("PASS offline memory review, local deletion and startup sync behavior.")
    kokoro_start = app_source.find("async function ejLoadKokoro")
    kokoro_end = app_source.find("async function ejKokoroSpeak", kokoro_start)
    if kokoro_start < 0 or kokoro_end < 0:
        raise SystemExit("Kokoro local voice setup is missing.")
    kokoro_source = app_source[kokoro_start:kokoro_end]
    persist_at = kokoro_source.find("navigator.storage?.persist")
    download_at = kokoro_source.find("KokoroTTS.from_pretrained")
    if persist_at < 0 or download_at < 0 or persist_at > download_at:
        raise SystemExit("Kokoro must request persistent browser storage before downloading model files.")
    if "navigator.storage?.persisted" not in kokoro_source:
        raise SystemExit("Kokoro must report whether browser storage persistence was granted.")
    print("PASS Kokoro storage persistence request and restore-status checks.")
    service_worker = (ROOT / "sw.js").read_text(encoding="utf-8")
    for required_asset in ('"./cyber-intel.js"', '"./ej-tools.js"'):
        if required_asset not in service_worker:
            raise SystemExit(f"Required local script is missing from the offline app shell: {required_asset}")
    cache_match = re.search(r'const CACHE_NAME = "ej-nexus-shell-v(\d+)";', service_worker)
    if not cache_match or int(cache_match.group(1)) < 1:
        raise SystemExit("Service-worker cache name must contain a positive version number.")
    print("PASS desktop chat newline, provider-key cleanup, privacy notice and cache checks.")
    print(f"Validated {len(parser.scripts)} inline JavaScript block(s).")


if __name__ == "__main__":
    main()
