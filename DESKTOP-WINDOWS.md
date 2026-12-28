# EJ Nexus for Windows

EJ Nexus Desktop is a standalone Windows application built with Electron. It packages the existing EJ Nexus interface and assets locally, opens in its own application window, and does not require a browser window.

## Build outputs

The Windows build workflow produces:

- **EJ-Nexus-Setup** — a normal Windows installer with Start Menu and optional Desktop shortcuts.
- **EJ-Nexus-Portable** — a portable executable that can run without a traditional installation.

Both are 64-bit Windows builds. The installer is currently unsigned, so Windows SmartScreen may show an unknown-publisher warning until a code-signing certificate is configured.

## Offline use

The app shell and interface are included in the installer. EJ Nexus Offline AI still requires an internet connection the first time to download the selected local model and its runtime assets. Once model preparation and browser runtime caching have completed, the app can use that local model without internet for supported text conversations. Offline voice additionally requires a compatible Chromium speech-recognition implementation, an English (UK) on-device speech pack, and an installed local English speech voice.

Live web search, cloud AI, Google sign-in/sync, remote device linking, and other cloud services still need internet. Offline AI model files are stored in the Windows user's application data and are not bundled into the installer.

## First launch

The Windows desktop build selects the Laptop device profile automatically so the existing laptop-only Offline AI settings are available. No phone, tablet, or TV profile is changed.

## Security

The app uses a dedicated secure origin named ejnexus://app, a sandboxed renderer, context isolation, and disabled Node integration. Web links open in the system browser. The local Pilot bridge remains loopback-only and token-protected; its companion must be started separately.

## Development

Requirements: Node.js 22 or newer.

Run npm install, npm run check:desktop, then npm run build:win.
