# EJ Nexus — Android app

The Android track is a Flutter host for the existing EJ Nexus app. It keeps the approved web experience intact while adding native Android capabilities around it.

## Current implementation

- Loads the official EJ Nexus app inside a Flutter WebView; the website remains the source of truth for the interface and feature behaviour.
- Native speech recognition bridge for voice input, with an opt-in local speaker profile and a four-second speaker-match preflight before Android tap-to-talk starts.
- Native Android Text-to-Speech fallback when cloud and downloaded local voices fail; it uses the installed system TTS engine and its language/voice settings.
- Encrypted speaker embeddings stored locally in Android secure storage; temporary enrolment and verification WAV files are deleted after processing. The approximately 27 MB English model is downloaded once and SHA-256 verified.
- Native camera and file picker integration for image/file attachments.
- Native accessibility Pilot bridge with explicit enable/start/stop controls, local screen inspection/scroll/tap actions and sensitive-action protections.
- Resume-time Firebase messaging token refresh and notification lifecycle handling.
- Android notification and incoming-call handling when Firebase Android configuration is supplied to the build.
- Android back navigation, external intent handling and permission checks restricted to the EJ Nexus origin.

## What is not complete yet

- The main screens are still rendered by the web app; this is not yet a full native Flutter rewrite.
- Google sign-in, Device Link, push notifications, voice playback, camera analysis, speaker matching and Pilot need testing in the installed APK on a real Android phone.
- Speaker matching is experimental, uses a provisional threshold that is not calibrated for Nigerian accents or all microphones, and is not liveness detection. It is a session-start check, not continuous verification of every speaker segment. It must not protect sensitive actions. Browser speaker verification is not implemented; hands-free wake-word activation is disabled until continuous speaker checks exist.
- Native background work and full offline AI inference are not implemented. Android offline Pilot is limited to supported local commands; it is not autonomous offline AI.
- Real notification delivery with EJ Nexus fully closed, Offline Pilot, speaker enrolment/matching, and all native permissions still require physical-device testing.
- Do not replace the working web app while native parity is being developed.

## Optional local voice profile setup

1. Open Settings → Voice customisation in the installed Android app.
2. Tick the explicit local-processing consent box, then choose **Enroll / replace my voice**.
3. Keep the phone online for the first model download. Follow the on-screen prompts and speak naturally for each of the three samples.
4. Use **Test voice match** to check that the enrolled profile is recognised. If it rejects your voice, repeat enrolment in a quiet place.
5. Use **Delete voice profile** to remove the encrypted local embedding. Enrol separately on each device.

The profile is scoped to the linked Google account email when one is available; otherwise it uses a device-local identifier. It is not cloud-synchronised. The final Android speech fallback uses the installed TTS engine; depending on that engine, speech synthesis may require network access. Android tap-to-talk checks the speaker once before listening; it does not continuously re-check every speaker segment. Hands-free wake-word activation stays disabled until continuous speaker verification is implemented. Voice matching is not liveness detection and is not a security factor for sensitive actions.

## Offline Pilot quick check

1. Install and open the latest EJ Nexus Android build while online so the app shell is cached.
2. In Android Settings, enable the EJ Nexus Accessibility service only if you want to use native Pilot actions.
3. Return to EJ Nexus, open Pilot and explicitly switch Pilot on.
4. Turn on Airplane mode and test only supported local commands such as screen inspection or scrolling.
5. Turn Pilot off when finished. Cloud AI, web search, account sync, remote Device Link and push delivery need connectivity.

Do not assume a successful APK build proves this works on every Android model. Test on the target phone and review the Android permission prompts.

## Build locally

Install Flutter stable and the Android SDK, then:

```sh
cd mobile
flutter pub get
flutter run
flutter build apk --release
```

## Security and compatibility

- API provider secrets remain server-side; never add service-role, Gemini, OpenRouter, Éist or VAPID private keys to this app.
- Native message handlers accept commands only from the official EJ Nexus origin.
- Purchases, checkout, order submission and payment actions are not supported by EJ Nexus Pilot.
- Firebase push delivery is optional and requires the owner-managed Android Firebase configuration at build time.
