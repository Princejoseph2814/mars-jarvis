# EJ Nexus — Android app

The Android track is a Flutter host for the existing EJ Nexus app. It keeps the approved web experience intact while adding native Android capabilities around it.

## Current implementation

- Loads the official EJ Nexus app inside a Flutter WebView; the website remains the source of truth for the interface and feature behaviour.
- Native speech recognition bridge for voice input.
- Native camera and file picker integration for image/file attachments.
- Native accessibility Pilot bridge with explicit enable/start/stop controls and sensitive-app protections.
- Android notification and incoming-call handling when Firebase Android configuration is supplied to the build.
- Android back navigation, external intent handling and permission checks restricted to the EJ Nexus origin.

## What is not complete yet

- The main screens are still rendered by the web app; this is not yet a full native Flutter rewrite.
- Google sign-in, Device Link, push notifications, voice playback, camera analysis and Pilot need testing in the installed APK on a real Android phone.
- Native background work and full offline AI are not implemented.
- Do not replace the working web app while native parity is being developed.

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
