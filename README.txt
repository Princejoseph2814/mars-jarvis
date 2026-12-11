EJ NEXUS — CHAT + MULTIMODAL UPDATE

CONTENTS
- index.html: updated EJ Nexus app
- manifest.webmanifest and icon files: installable PWA branding
- sw.js: offline app-shell caching
- privacy.html: data and API-key disclosure

NEW CHAT FEATURES
- Full-screen chat mode and voice/chat switching
- Clear command history and start-new-chat control
- Attach up to 5 images, PDFs, audio files, MP4/WebM videos or plain-text files (18 MB total limit); support depends on the selected Gemini model and API limits
- Gemini image generation using gemini-3.1-flash-image; requires API access/quota
- Optional forced Google Search grounding; automatic search remains enabled for current-information questions
- Download generated images

SETUP
1. Upload the package contents to the same folder on an HTTPS static host. Keep index.html, manifest, sw.js, privacy.html and icons together.
2. Open EJ Nexus in Chrome. Use Settings > Get a Gemini API key, paste the key and Test key.
3. If using Google Drive/Calendar, configure your Google OAuth client ID and authorised origins/redirect URIs as before.

IMPORTANT LIMITATIONS
- This is a browser-only build. Gemini calls use the user's own API key directly from the browser. This is convenient for private testing but is not a secure production architecture for a public app. Use a server-side proxy with authentication, rate limits, per-user quotas and secrets management before public release.
- Native Gemini app features are not all available through the Gemini API. Some features require different models, paid billing, Google Cloud project configuration, or separate integrations.
- Live Gemini voice/video streaming, Veo video generation, deep autonomous research workflows, Gmail integration and system-wide Android control are not fully implemented by this static update.
- Video/audio/document handling depends on the selected model's supported input modalities and size limits. If a request fails, try a smaller file or another supported model.
- Generated images are shown in the current chat session and can be downloaded; they are not stored in the app's conversation history.

API KEY SAFETY
Do not use your personal API key on public/shared devices. Each user should use their own key unless EJ Nexus is connected to a properly secured backend. See privacy.html.
