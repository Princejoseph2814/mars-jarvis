# EJ Nexus native migration rules

## Non-negotiable design rule
The existing root `index.html` is the source of truth for the EJ Nexus visual design and interaction model. The native app must reproduce it; it must not introduce a replacement visual identity.

Preserve:
- Original futuristic HUD, typography, colour tokens, gradients, borders, shadows, glass effects and animation timing.
- Original bottom-right opaque navigation menu and section order.
- Original page layouts, spacing, cards, controls, icons, button labels, empty states and responsive behaviour.
- Original chat composition, voice controls, Agent Core console and memory manager.
- Original onboarding, tutorials, settings, dashboards and feature-specific UI.
- Existing behaviour and user preferences unless a feature is being repaired.

Do not simplify a screen into a generic Flutter scaffold, change navigation, rename features, remove controls, or redesign any page without explicit user approval.

## Migration method
1. Inventory each original section and its controls from root `index.html`.
2. Rebuild one screen at a time in Flutter with a visual comparison against the original app at matching phone dimensions.
3. Keep design tokens and reusable widgets centralised; do not approximate each screen independently.
4. Connect each control to a real native implementation or the existing EJ Nexus backend. Do not leave decorative/nonfunctional buttons.
5. Keep feature parity checklist and regression-test existing flows before marking a screen complete.
6. Do not replace the live GitHub Pages app during native development.

## Android compatibility
- Produce release APKs for `armeabi-v7a`, `arm64-v8a`, and `x86_64` where supported by Flutter.
- Keep minimum Android SDK as low as the Flutter/plugin stack safely supports; document any feature-specific minimum version.
- Test on Android versions and OEMs, including TECNO/HiOS, Infinix/XOS, Samsung/One UI and Pixel/AOSP where available.
- Handle denied/revoked permissions, battery optimisation, background execution limits, no network, low storage and app process recreation.
- Clearly distinguish features supported in foreground from those Android restricts in the background or when the app is force-stopped.
- Never claim universal compatibility or feature completion without device-level tests.

## Completion criteria
A screen is complete only when its appearance matches the original, its controls work, its data persists appropriately, errors are handled, accessibility and screen sizes are checked, and regression tests pass.
