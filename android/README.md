# EJ Nexus Remote (Android companion)

This is an optional Android companion for the EJ Nexus PWA. It is a separate app because Android can perform local-network discovery and TV control that a normal browser PWA cannot reliably do.

## Current implementation status

- **Roku TV:** initial ECP connection, device-info check, SSDP discovery, navigation, Back, Home and Play/Pause commands.
- **Samsung Tizen, LG webOS, Android/Google TV, Fire TV and Hisense VIDAA:** listed as future adapters; they are **not implemented yet**. Do not select these expecting control to work.
- This is an early developer build, not yet a public-ready universal remote.

## Requirements

- Android 8.0 (API 26) or newer.
- Phone and TV connected to the same local Wi-Fi network.
- Roku TV with ECP enabled/reachable on the local network (TCP port 8060).
- Some routers isolate wireless clients; disable AP/client isolation if devices cannot see each other.

## Build

From this directory with JDK 17, Android SDK platform 35 and Gradle 8.9:

```sh
gradle --no-daemon assembleDebug
```

APK output:

```
app/build/outputs/apk/debug/app-debug.apk
```

The repository GitHub Actions workflow builds the debug APK and uploads it as an Actions artifact. Debug APKs are for testing; a release APK should be signed before public distribution.

## Security and privacy

- No account or cloud API key is required by this companion.
- TV commands are sent directly over the local network.
- Roku ECP uses local HTTP on port 8060; Android cleartext traffic is enabled for this local protocol. Keep this app on trusted networks.
- Only connect to TVs you own or are authorized to control.
- Local network discovery may be blocked by guest Wi-Fi, router isolation, VPNs or the TV's network settings.

## Roadmap

1. Confirm Roku connection and command handling on physical devices.
2. Add platform-specific secure pairing for Samsung and LG.
3. Add Android/Google TV and Fire TV support where supported by the TV/device API.
4. Investigate VIDAA support by exact model and firmware; do not assume all Hisense TVs share one protocol.
5. Add a safe app-to-app handoff from EJ Nexus to this companion.
