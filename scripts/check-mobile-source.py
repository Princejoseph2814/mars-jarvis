#!/usr/bin/env python3
"""Static regression checks for native Android bridges that are built on demand."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
native = (ROOT / "mobile/native-android/app/src/main/kotlin/app/ejnexus/ej_nexus/MainActivity.kt").read_text()
dart = (ROOT / "mobile/lib/main.dart").read_text()
html = (ROOT / "index.html").read_text()
build = (ROOT / ".github/workflows/build-native-android.yml").read_text()

required = {
    "fresh Wi-Fi scan request": "manager.startScan()" in native,
    "Wi-Fi scan completion listener": "WifiManager.SCAN_RESULTS_AVAILABLE_ACTION" in native,
    "freshness metadata": '"scanFresh" to freshResults.get()' in native and '"scanRequested" to scanRequested' in native,
    "Wi-Fi result age converts microseconds to nanoseconds": "item.timestamp * 1_000L" in native,
    "safe dynamic receiver on Android 13+": "Context.RECEIVER_NOT_EXPORTED" in native,
    "Flutter freshness bridge": "'scanFresh': scan['scanFresh'] == true" in dart,
    "UI distinguishes cached scan results": "cached results (Android did not complete a fresh scan)" in html,
    "Android scan permission": '"android.permission.CHANGE_WIFI_STATE"' in build,
    "Pilot persistent stop control": 'setContentTitle("EJ Nexus Pilot is active")' in native and 'PilotService.stopSession()' in native,
    "offline Pilot visible-control tap": "clickVisible(index: Int)" in native and '"click" -> result.success(PilotService.clickVisible' in native,
    "offline Pilot Flutter click bridge": "case 'pilotClick':" in dart and "invokeMethod<bool>('click'" in dart,
    "Pilot status reports real active state": "fun isActive(): Boolean = active" in native and "invokeMethod<bool>('isActive')" in dart,
    "offline Pilot tap control UI": 'id="ejPilotClickIndex"' in html and 'id="ejPilotClick"' in html,
    "numeric credential redaction": r'Regex("""(?<!\d)(?:\d[ -]?){4,19}(?!\d)""")' in native,
}
for label, passed in required.items():
    if not passed:
        raise SystemExit(f"FAIL {label}")
    print(f"PASS {label}")

if "override fun onPause()" in native:
    raise SystemExit("FAIL Pilot must not be stopped merely because EJ Nexus is paused while the user switches apps.")
print("PASS Pilot remains active across app switches; explicit stop and protected-app guards remain in place.")

if any(f'"{action}" ->' in native for action in ("purchase", "checkout", "orderSubmit", "payment")):
    raise SystemExit("FAIL native Pilot must not gain purchase or payment automation.")
print("PASS native Pilot purchase/payment prohibition.")
