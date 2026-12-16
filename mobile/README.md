# EJ Nexus — Native Android

This is the Flutter-based native Android application track. It is deliberately separate from the GitHub Pages PWA, which remains unchanged.

## Current foundation

- Native Flutter app shell with Home, Chat, Agent Core, Study Hub and Settings.
- Futuristic dark HUD styling.
- Local preferred-name setting.
- Native chat screen wired to the existing Supabase `ej-ai` Edge Function. Provider keys remain server-side.
- Agent Core and Study Hub screens are scaffolds; authenticated memory, jobs, planning, camera scanning, voice and native background work are subsequent milestones.

## Build locally

Install Flutter stable and Android SDK, then:

```sh
cd mobile
flutter pub get
flutter run
flutter build apk --debug
```

APK output: `build/app/outputs/flutter-apk/app-debug.apk`.

## Important

The existing browser app and its Supabase backend are not removed. Native sign-in and migration of the existing anonymous device profile must be implemented before connecting private Agent Core memories and tasks. Do not put service-role keys, Gemini keys, OpenRouter keys, Eist keys or VAPID private keys in this app.
