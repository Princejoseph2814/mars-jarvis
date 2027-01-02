EJ NEXUS
========

Live PWA: https://princejoseph2814.github.io/mars-jarvis/
Repository: https://github.com/Princejoseph2814/mars-jarvis
Default branch: main

EJ Nexus is a browser-based personal assistant and installable Progressive Web App. The website is hosted on GitHub Pages. The Flutter Android application is in /mobile and wraps the EJ Nexus web experience with native Android integrations.

CURRENT FRONTEND
----------------
- Chat, voice input, cloud text-to-speech, and a separate Live Voice conversation screen.
- Shared AI requests go through the Supabase Edge Function ej-ai. Normal users do not need to supply a provider API key.
- Éist is the default cloud text-to-speech voice. Gemini TTS remains an optional alternative. If cloud speech is unavailable, the app reports the failure; it does not silently switch to the phone's default voice.
- Agent Core supports private background jobs, generated results, reminders and proactive review cycles through deployed Supabase functions.
- Agent Core background items have delete controls; pending jobs can also be cancelled.
- Notes, tasks, reminders, routines, saved facts, chat history and study data are stored locally by default.
- Study Hub supports quizzes, interactive flashcards, notes, practice, timed exams, a study dashboard, and image/PDF scan requests. Subject selection now populates a topic list with All Topics at the top. The topic list is a syllabus guide, not a guarantee of exhaustive coverage for every exam board.
- Research, daily briefing, personal dashboard, quick launch, Data Saver, optional Google Drive sync and optional Calendar access.
- Background Web Push and scheduled reminders use the deployed ej-push function and the Supabase worker. Delivery depends on VAPID configuration, permission, browser support, and device/network behaviour.
- PWA resume logic restores the last section, scroll position and selected drafts when the browser permits it.
- Battery percentage/charging status is displayed only on browsers that expose the Battery Status API.
- An Android remote companion project exists under /android. The current companion has Roku discovery and Roku ECP controls only. Other TV adapters are not yet implemented.

SERVER FUNCTIONS
----------------
The Supabase project uses these Edge Functions:
- ej-ai: shared AI gateway for text, supported vision requests, provider fallback and speech services.
- ej-agent: authenticated Agent Core API for private memory, preferences, jobs and goal reasoning.
- ej-agent-worker: scheduled background processing and proactive review.
- ej-live-call: authenticated live-call bridge.
- ej-push: push subscriptions and scheduled reminder handling.
- ej-device-link: verified-account device pairing and restricted device commands.
- ej-feature-unlock: server-verified access to locked features.

Function versions and provider order change as deployments are made; this README intentionally avoids hard-coding version numbers or promising a particular free provider. Check the Supabase dashboard and current function source for live deployment status. The repository mirrors function source in supabase/functions, but a GitHub commit does not deploy Supabase Edge Functions. Deployments must be made separately through Supabase.

AI AND FREE-TIER LIMITS
-----------------------
Provider keys are stored in Supabase Function Secrets, not in index.html or browser local storage. The shared gateway has usage guards and free-model fallback. Free provider quotas, models and service availability can change. There is no promise of unlimited free AI, and no paid billing or automatic upgrade should be enabled without the owner's explicit approval.

GOOGLE CONNECTIONS
------------------
Google Drive and Calendar are optional. Drive sync stores an app data file in the connected user's Drive. Google tokens are handled by the browser app. Review the consent screen and Google's privacy information before connecting. The app's Google OAuth configuration and verification status are separate from the AI gateway.

PRIVACY AND SECURITY
--------------------
Read privacy.html and terms.html before public release. Local data is stored in the browser unless synced or sent to a backend feature. Prompts, study scans and attachments are sent to the AI service used for that request. Agent Core jobs and push subscription data are stored on the Supabase backend. Never put service-role keys, provider keys, VAPID private keys or worker secrets in public frontend files. The optional Android-only speaker profile is opt-in, processed locally and disclosed in privacy.html and terms.html; third-party model attribution is in mobile/THIRD_PARTY_NOTICES.md.

DEVICE LINK AND DESKTOP COMPANION
---------------------------------
Device Link uses verified Google account identity and a private per-device
credential. The deployed Edge Function supports browser commands plus a
restricted desktop command set. The optional desktop companion is in
/desktop-agent and has a Python standard-library runtime; GitHub Actions builds
standalone Windows, macOS and Linux executables. Local/offline mode binds to
localhost and uses a one-time token. It supports ping, basic OS information,
opening HTTP(S) links, launching Calculator/default text editor/file manager,
local notifications, one-time screenshots and an explicitly started live
view-only screen preview (about two-second refresh). The live preview stops
when the page is hidden or closed. It does not inject mouse/keyboard input, run
shell commands, browse arbitrary files, or provide autonomous desktop control.
The companion must be running. The exported cloud Device Link setup JSON and
local session token are secrets and must be kept private.

Device Link and local Pilot are not full remote desktop: arbitrary mouse/keyboard
control, arbitrary file transfer and autonomous desktop interaction are not
implemented. The local live preview is view-only. Do not treat a successful
GitHub build as proof of real-device pairing or remote action execution.

DEVICE LIMITATIONS
------------------
Microphone, camera/torch, notifications, battery data, speech recognition, background push, app launching and remote control depend on browser/device support and permissions. PWA shell caching does not make cloud AI, Google services, research or push delivery work offline. Laptop Offline AI requires a compatible WebGPU browser, sufficient memory/storage, a one-time online model download and successful local model preparation. Android offline Pilot commands require the app shell to have been cached and Android Accessibility permission/Pilot activation; autonomous offline AI planning is not guaranteed. The current TV companion does not yet control all TV brands.

BUILD AND RELEASE
-----------------
GitHub Pages deploys from main at the repository root. The Android companion APK is built by .github/workflows/build-android-remote.yml. Download its artifact from GitHub Actions; the debug APK is not a signed production release. Users must install it themselves and approve Android's install prompt.

Before a public release, test normal browser and installed-PWA use, mobile and landscape layouts, microphone/camera permissions, voice provider failure, AI quota failover, push delivery with the app closed, account/data isolation, export/deletion, and Android device compatibility. A green GitHub build verifies compilation/deployment, not every real-device feature.


System diagnostics: The Settings system-health panel checks secure context, online/network quality, service-worker registration, notification permission, camera/microphone API availability (without opening either), audio support, local storage usage and shared AI gateway response time. It classifies warnings and failures and shows recovery suggestions; it never requests new permissions or claims that a browser capability guarantees device support. Linked-device security can be refreshed separately.

INTELLECTUAL PROPERTY AND OWNERSHIP
-----------------------------------
Copyright © 2027 Joseph Osemobor. All rights reserved in the original EJ Nexus
software code, original interface and visual designs, original documentation, and
other original materials to the extent owned by or lawfully controlled by the
project owner.

EJ Nexus is a proprietary project. No general permission is granted to copy,
modify, redistribute, publish, sublicense, sell, or commercially exploit the
original EJ Nexus materials. Written permission from Joseph Osemobor as rights holder is required,
except where applicable law or a platform's mandatory terms expressly allow an act.

This notice does not claim ownership of third-party software, open-source
dependencies, APIs, trademarks, fonts, media, or other materials belonging to
their respective owners. Those materials remain subject to their own licences
and terms. Contributions by other people may carry separate rights unless
validly assigned or licensed to the project owner.

The repository is currently public. GitHub's Terms of Service allow GitHub users
to view and fork public repositories through GitHub. That platform permission
does not grant a general licence to reuse the code outside those GitHub
platform functions. For stronger source-code confidentiality, the repository
would need to be made private and the public website hosted separately.

Claimed copyright owner / project rights holder: Joseph Osemobor.
For ownership enquiries or permission requests, contact Joseph Osemobor through
the developer contact shown on the app's Google consent screen.
