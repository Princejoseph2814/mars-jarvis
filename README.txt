EJ NEXUS
========

EJ Nexus is a browser-based personal assistant and installable Progressive Web App (PWA). It is hosted as a static website. This repository contains the app source and its supporting files.

LIVE SITE
---------
https://princejoseph2814.github.io/mars-jarvis/

REPOSITORY FILES
----------------
- index.html — main EJ Nexus application.
- manifest.webmanifest — PWA name, display settings and icon references.
- sw.js — service worker for caching the app shell and providing limited offline access.
- privacy.html — privacy and data-handling information.
- icon-192.png, icon-512.png, icon-maskable-512.png — app icons.
- Google verification HTML file — domain/site verification file; keep it if the connected Google service still requires it.

FEATURES PRESENT IN THE CURRENT FRONTEND
----------------------------------------
The current index.html includes:
- Chat and voice interaction, subject to browser support and permissions.
- Agent Core: a central workspace for Notes, Tasks, Reminders, Schedule, Research and queued Background Work. Agent Core jobs and generated results are stored in the connected EJ Nexus backend under a private device profile.
- Local saved facts/memory, routines and chat history.
- Study Hub activities, including quizzes, flashcards, study notes, practice and study-page scanning.
- Research requests using Gemini and Google Search grounding when enabled/supported.
- Agent Core background task processing through the deployed Supabase Edge Functions and scheduled worker. Clear long-running requests sent through Chat or Voice (for example, “prepare a report on renewable energy in the background”) are routed to the Agent Core queue. This currently handles queued tasks/research/reminders; it is not a general-purpose always-on autonomous agent.
- Personal dashboard, appearance settings and quick-launch links.
- Data Saver controls intended to reduce optional media and background data use.
- Optional Google Drive data sync and optional Google Calendar access.
- Browser notifications and selected Android app/MacroDroid actions, where supported.
- Background Web Push notifications and server-scheduled reminders using the Supabase `ej-push` Edge Function, VAPID keys and the existing minute worker. Users must grant browser notification permission; the private VAPID key must be configured as the `EJ_VAPID_KEYS` Edge Function secret before remote push delivery can work.
- Voice Conversation Mode: turn-based hands-free conversation that listens again after Jarvis finishes speaking, subject to microphone and browser speech-recognition support.
- A four-page in-app guide and keyboard/remote navigation support.

A feature appearing in the interface does not mean it works on every device. Browser permissions, device capabilities, Google account setup, model support, API quota and network availability can affect results. Test important features on the devices you intend to support.

AI SETUP — IMPORTANT
--------------------
The current published frontend calls the Google Gemini API directly from the user's browser. The user must provide a Gemini API key in EJ Nexus Settings before AI-powered answers and related AI features can work.

The key is stored in browser local storage on that device. This is convenient for private testing, but it is NOT a secure way to operate a public multi-user AI service. A browser-stored key can be inspected or copied by someone with access to that browser.

Do not put a private owner API key into the public HTML, JavaScript, repository, or browser. The deployed Supabase backend currently powers Agent Core job creation, private job listing and background processing. It is NOT a general-purpose Gemini proxy for ordinary chat: normal Gemini chat/research requests from the frontend are still sent directly from the browser. Do not describe the app as using a protected server key for all AI features.

Google AI Studio/API availability, free quotas, billing rules and model availability can change. Do not promise unlimited or permanently free AI use.

GOOGLE ACCOUNT CONNECTIONS
--------------------------
Google Drive is optional. When connected, EJ Nexus uses the Google Drive file permission to create or update its app data file (named jarvis-data.json) in the connected user's Drive.

Google Calendar access is optional and requests the calendar.events scope when the Calendar option is enabled. Users should review the Google consent screen and can revoke access from their Google Account settings.

The current frontend stores Google sign-in token information in browser storage. This is another reason not to use a shared or untrusted device.

DATA AND PRIVACY
----------------
Read privacy.html before using the app. In brief:
- Most app records and settings are stored in the browser on the device. Agent Core job instructions, due dates, statuses and generated results are stored in the Supabase backend and associated with the private profile.
- Ordinary Gemini prompts and AI attachments are sent directly to Google when those frontend AI features are used. Agent Core background-job instructions are sent to the EJ Nexus Supabase backend and processed by its worker using the configured Gemini service.
- Optional Drive sync stores the app data file in the user's Google Drive.
- Optional Calendar features communicate with Google Calendar.
- The weather feature can send the device coordinates to Open-Meteo after the user requests location-based weather.
- Browser permissions and optional integrations are controlled by the user and the relevant browser/provider.

The app includes data export and local-data clearing controls. Clearing browser data does not automatically delete a separate copy already synced to Google Drive, revoke Google permissions, or remove information already sent to third-party services.

OFFLINE AND DEVICE LIMITATIONS
------------------------------
The service worker caches the app shell. This does not make Gemini AI, Google Drive, Google Calendar, weather, external app links or all other online services work offline.

Local reminders can speak and display notifications while EJ Nexus is running. Background reminder delivery is now wired through Web Push and the scheduled Supabase worker, but it remains inactive until the owner configures the private `EJ_VAPID_KEYS` Edge Function secret and each user enables push permission. Delivery is still subject to browser, device, network and operating-system behaviour.

Microphone, camera/torch, battery information, speech recognition, notifications, app launching and TV remote controls depend on the device and browser. Some features may be unavailable or require HTTPS, permission, or additional Android configuration.

DEPLOYMENT NOTES
----------------
For GitHub Pages, publish from the main branch and repository root. Keep index.html, manifest.webmanifest, sw.js, privacy.html and the icon files together in the published root unless the paths in the app are changed too.

After changing the app shell, review the service-worker cache version in sw.js so returning users can receive the new files. Test a normal browser visit, an installed PWA, offline loading, mobile layout, landscape layout and any target TV browser.

This README describes the frontend and the currently deployed Agent Core backend integration. It is not a statement that every feature has passed device testing, and it is not a substitute for a security review before public launch.
