# EJ Nexus — Remaining Tasks: Audit and Status

Audit date: 2026-12-28. Status key: **Done** (built and verified), **Partial** (built, not fully verified or missing parts), **Missing** (not built), **Unverified** (code exists, behaviour not tested on a device).

Web-first readiness is the current priority. Some Android features have been attempted on a phone, but the latest APK did not open successfully; Android work is paused until the web experience is ready. Items marked Unverified need a real-device test before they count as fixed.

| # | Area | Status | What exists | What is missing or unverified |
|---|------|--------|-------------|------------------------------|
| 1 | AI Chat Engine | Partial | Free-first provider chain in `ej-ai` (NVIDIA NIM, OpenRouter, NeuralAI; Gemini final fallback); streaming replies; per-user quota; provider latency/outcome logs; rapid duplicate-submit guard; NeuralAI hedged fallback starts after 2.5 seconds when primary providers are still pending (PR #99; Edge Function v144) | Monitor new latency/success rates; test response speed and stream failover on devices |
| 2 | Voice Assistant | Partial | Éist voice with Daniel/George fallback; automatic chat failover; recovery of the continuous mic after speech; chat-mode voice input; stale-reply fix; interim HUD reset; configured-wake-word barge-in listener | Still needs real Android testing for recognition stability, barge-in and provider failover; browser/device behaviour can vary |
| 3 | Live Web Search | Partial | `web-search` action with Tavily, DuckDuckGo and Gemini grounding; background search with follow-up answer; in-app source cards; query-aware relevance and topic/location filters across providers (PR #98; Edge Function v143) | Real searches still need phone testing; relevance filter may intentionally return no links when no source meets the requested topic/location |
| 4 | Device Link | Partial | Verified Google identity kept separate from Drive; secure device-secret registration; revoked-device re-link repair; single-claim command polling; stale command expiry; shared Google account now resolves to one canonical EJ Nexus profile across separate device sessions; conflict-safe cloud data saves and tombstone-aware merges | Phone/laptop pairing, desktop companion, live command delivery, and cross-device restore still need real device testing |
| 5 | Background Services | Partial | `ej-agent-worker` cron every minute; push via `ej-push`; daily briefing and reminder sync; push released on sign-out (PR #57) | Native Android background work missing; battery and enable/disable controls unverified |
| 6 | Jarvis Calls | Partial | `ej-live-call` and incoming-call UI | Connection, answer/reject, end-call, and mic status unverified on a device |
| 7 | Memory & Sync | Partial | Drive sync with local fallback; memory auto-capture; sensitive-topic filter (PR #55); deletes via `ej-agent` memory actions | Deleted-item resurrection not re-tested; cross-device deletion unverified; duplicate guard partial |
| 8 | Camera & Vision | Partial | Camera flash and double-tap switching; capture/review UI; image analysis now requests complete JSON so the gateway can detect empty OpenRouter vision responses and continue to Gemini fallback (PR #100); app-shell cache v247 (PR #101) | Actual vision-provider availability and Save/Delete/Analyse still need real Android testing |
| 9 | Android App | Paused | Flutter WebView host in `mobile/` with native speech recognition, camera/file picker, accessibility Pilot and optional Firebase notifications; version 1.0.3+4 APK built successfully in workflow #82 after the Hybrid Composition change (PR #104) | User reported the APK did not open on their phone and deleted it. Do not make further APK attempts until web readiness is complete; later diagnose the actual install/startup failure. This is not a full native rewrite; Firebase push needs owner-managed config |
| 10 | Agent Core | Partial | `ej-agent` actions (jobs, memories, preferences, call triggers) | Multi-step planning; confirmation before sensitive actions; clarification prompts; purchase code confirmed absent in app, server and mobile (audit 2026-12-28; mobile policy comment in MainActivity.kt) |
| 11 | Study Hub | Partial | Activities up to 100 questions; in-app study panel (PR #56); flashcards, quiz, notes, timed exam | No OCR code found in repo (audit 2026-12-28); document-based questions missing; accuracy and explanation quality unverified |
| 12 | Offline support | Partial | Versioned service-worker app shell (PR #107); local notes, tasks, reminders, planner and chats; laptop-only Offline AI path using WebLLM + Qwen2.5 0.5B, with explicit opt-in model preparation, browser-side model caching, and offline text-chat routing (PR pending) | Requires a WebGPU-capable laptop browser, successful first-time online model download and real-device validation. Live search, vision, cloud sync, calls and remote actions still require internet. Never expose or download the model on phones, tablets, desktops or TVs |
| 13 | App Integrations | Partial | Google Drive and Calendar link; composio references | Integration management screen; reconnect flow; permission scoping |
| 14 | Demigod | Done (headless test) | On by default (owner request, overrides brief); toggle turns it on or off and is saved; gated controls show "Demigod feature is disabled please enable it to continue" when off (PR #59) | Device test on phone still needed; advanced features beyond the four gated controls not yet reviewed |
| 15 | Cross-platform | Partial | Responsive HUD; device profile setting | Windows, macOS, Linux, Chromebook testing; device pairing reliability |

## Completed in this audit cycle (merged)
- Device Link recovery and account sync: restore missing `account_link`, `account_data_get`, and `account_data_save` backend actions; map each verified Google identity to one canonical EJ Nexus profile across separate anonymous device sessions; add revision-checked cloud saves that merge notes, tasks, chats, settings, and deletion tombstones; repair re-linking of previously revoked devices; prevent overlapping polls from claiming the same command; expire stale commands after 24 hours; add periodic cloud refresh and refresh the app shell cache to v237.
- Dynamic study panel, EJ NEXUS intro, widget actions staying in place, app icons regenerated.
- Review fixes: Google token refresh timeout, sensitive-topic memory filter, matchPA word-boundary regex, service worker cache limited to basic same-origin responses.
- Sign-out releases the device push subscription.


- Live Web Search relevance filters across Tavily, DuckDuckGo and Google grounding (PR #98; deployed `ej-ai` v143).
- AI provider long-tail reduction: NeuralAI is started as a 2.5-second hedged fallback when primary providers are still pending (PR #99; deployed `ej-ai` v144).
- Camera analysis now uses a complete JSON response so empty OpenRouter vision replies can fall through to Gemini (PR #100); shell cache bumped to v247 (PR #101).
- Android package version bumped to 1.0.2+3 and mobile documentation corrected to describe the actual WebView host/native bridge (PR #102).
- Android WebView switched to Hybrid Composition and release APK version 1.0.3+4 built successfully (PR #104; workflow #82); user reported the app did not open, so Android is paused.
- Agent Core Think now receives and uses the user's selected assistant name instead of hard-coding Jarvis (PR #105); `ej-agent` deployed as Edge Function v33.

## Outstanding, web-first priority order
1. Area 1: review live AI provider success/latency logs, verify fallback and streaming behaviour, and tune only from measured results.
2. Area 2: inspect the voice recovery, speech output, interruption and automatic chat-fallback paths; validate browser behaviour before returning to Android.
3. Area 3: re-check the deployed search providers and validate relevance for Nigeria/TikTok/local trend queries.
4. Area 8: validate the complete camera analysis path and error handling in a supported browser.
5. Areas 4 and 7: verify cross-device cloud merge, deletion tombstones and restore logic through web sessions; fix any reproducible resurrection issue.
6. Area 10: review Agent Core planning, confirmation gates and action boundaries; purchase functionality must remain absent.
7. Area 11: implement OCR and document-based study questions.
8. Areas 5, 6 and 13: audit background notifications, calls and integration reconnect flows; distinguish browser-capable work from native-only dependencies.
9. Area 12: test first-load caching and offline reopening; validate laptop-only WebLLM model download, cache persistence and offline text replies on real WebGPU laptops. Never expose or download the model on phones, tablets, desktops or TVs.
10. Areas 9 and 15: resume Android/TV/device testing only after web readiness; diagnose the failed APK launch before another build.

## Constraints from the brief
- Do not change the approved Orb Home design, branding, colours, or animations.
- Do not add purchase features.
- Do not require ordinary users to supply API keys.
- Offline AI is laptop-only. Device type is stored separately from the large-screen layout profile; tablets, desktops and TVs must never qualify just because their viewport is wide. Older wide-screen profiles must be reclassified before Offline AI eligibility is granted. Local model download is explicit opt-in, uses WebLLM's browser cache, and offline generation is text-only.
- The `ej-ai` CORS change is deferred until the mobile origin is confirmed (the Flutter client is not browser-bound).


## Update — 2 January 2027

The earlier audit table above is a historical snapshot and must not be read as the current release status without checking the latest commits and device tests. Since that audit:

- The desktop companion documentation now covers local/offline setup, one-time screenshots and the explicitly started live view-only screen preview. The preview refreshes locally about every two seconds and stops when EJ Nexus is hidden or closed.
- Local desktop preview does **not** provide mouse/keyboard injection, shell execution, arbitrary file access or autonomous desktop control.
- Android offline Pilot local commands have browser smoke coverage for screen inspection and for blocking purchase requests before a native action is invoked. Physical Android testing is still required.
- The service worker prioritises cached local WebLLM runtime assets for offline startup. Actual offline model inference remains dependent on successful model preparation, WebGPU and device resources.
- Push delivery TTL and Android resume-time token refresh were updated. Delivery with the app fully closed still requires a physical-device test and correct Firebase/notification configuration.
- Privacy Policy and Terms were updated to describe offline model storage, local companion screenshots/live preview, Android Accessibility use and the no-purchase restriction.

Automated CI success verifies only the checks run by that workflow. It does not prove offline inference, closed-app notifications, local pairing or Android Accessibility behaviour on a physical device. Do not mark these as fully verified until those tests are completed.


## Follow-up audit — 2 January 2027 (voice identity and documentation)

- The previous Android native voice watchdog/source-validation workflow #24 completed successfully. This verifies compilation/source checks for the timeout recovery change; it does not establish that speech replies are audible on a physical phone.
- The current Android bridge still uses `speech_to_text` to transcribe speech. It does not capture raw PCM for speaker embeddings, enroll a speaker, or verify speaker identity. The web wake-word handling currently consumes transcripts and is not speaker authentication.
- Offline speaker verification is technically feasible with sherpa_onnx 2.0.4 and a separate raw-PCM recording path. The upstream speaker-model release includes an English VoxCeleb model of about 26.5 MB. This is a candidate for evaluation, not an approved production model: accuracy for Nigerian English/accent, noisy microphones, threshold calibration, memory/CPU cost and replay/spoof resistance remain unverified.
- Do not enable voice-only wake activation until an explicit opt-in enrollment flow, local encrypted profile storage, model integrity checks, fail-closed behavior, delete/re-enroll controls, and authorized/unauthorized/no-profile/model-missing/offline tests are implemented. Raw enrollment audio must not be uploaded by default. Voice matching is not liveness detection and must not authorize sensitive actions.
- Browser/PWA voice identity is not implemented. If native speaker verification is unavailable, hands-free activation must not silently fall back to transcript-only acceptance; manual tap-to-talk remains available.
- Top-level README was corrected to remove stale hard-coded Supabase function versions/provider order and to point to the Flutter Android project under `/mobile`. Supabase function versions should be checked in Supabase, not frozen in README text.
- This audit does not mark speaker verification, camera AI, offline inference, background delivery, or physical-device behavior as complete.

- Live-search relevance was tightened in `supabase/functions/ej-ai/index.ts`: queries explicitly asking for Nigeria, Lagos, TikTok or trends now require the requested platform/geography/intent to appear in a result, rather than allowing unrelated global results to pass on partial keyword matches. Deployed to Supabase project `fuyhihdqzjydqdpzntkp` as active `ej-ai` version 167. This is a code/deployment confirmation; live result quality still needs real queries against the deployed endpoint.


## Follow-up implementation — 2 January 2027 (Android speaker profile and web wake safety)

- Added an opt-in Android-only speaker profile path using sherpa_onnx 2.0.4, the English 3D-Speaker ERes2Net model, raw WAV capture at 16 kHz, three enrollment samples, and encrypted local embedding storage through Android secure storage.
- The model is downloaded on first enrolment, checked against a pinned SHA-256 digest, and retained in the app-private support directory. Temporary WAV files are deleted after processing. No raw voice audio or embeddings are uploaded by this feature.
- Android native tap-to-talk now requires an enrolled profile and performs a four-second speaker-match preflight before speech recognition starts. The profile is device-local; its storage key is scoped by the linked Google email where available, otherwise a device-local identifier.
- Added Settings controls for explicit consent, enrol/replace, test and delete; added Privacy Policy, Terms and Android tutorial disclosures.
- The matching threshold is provisional, not calibrated for Nigerian English/accent or different phones, and no liveness detector is included. It is not an authorization method for sensitive actions and it is not continuous verification of every speaker segment.
- Hands-free wake-word activation is disabled in the web app until the speaker can be checked for each utterance. Browser speaker verification is not implemented. Tap-to-talk remains the fallback. Android tap-to-talk checks the speaker at session start, not continuously.
- The Android Flutter wrapper still needs a successful dependency resolution, static analysis, Kotlin compilation and release APK build after the new dependencies. Physical-phone enrollment, authorized/unauthorized matching, replay tests, and the target TECNO device remain unverified.

- Live voice-output logs showed Éist concurrency rejections followed by Fish Audio timeouts. The client now tries its prepared local Kokoro voice before browser device speech, and `ej-ai` returns a fast rate-limit response for Éist concurrency errors instead of waiting on the known-slow Fish Audio fallback. Deployed to Supabase as `ej-ai` version 168. Actual audio playback still needs a physical-device check.
- Android `1.0.4+5` debug/release build workflow #53305307989 completed successfully, but that artifact is superseded: it predates the ERes2Net model selection and native Android TTS fallback. Current app version is `1.0.5+6`; release/debug build workflow #53306452919 is queued. Even after CI succeeds, opening and testing on the target TECNO phone remains required.

- Speaker-model safety review: the first candidate CAM++ export has a documented length-phase artefact in its ONNX pooling output. It was replaced before release with the English ERes2Net model (26.5 MB; SHA-256 pinned in code), for which the reported issue found stable embeddings. This reduces one known model risk but does not replace device/accent/replay evaluation.

- The web shell cache is now `ej-nexus-shell-v315`, so installed PWAs can receive the latest voice controls, fail-closed wake-mode behavior and local Kokoro fallback code instead of retaining the older v314 shell.
- Supabase advisor review found the cron schema policies are not exposed to `anon` or `authenticated` via table grants; user-owned Agent Core tables enforce `auth.uid() = owner_id/user_id`. The remaining account-security warning is that leaked-password protection is disabled in Supabase Auth; this dashboard setting has not been changed from the project connector.

- Added a native Android Text-to-Speech fallback through `flutter_tts`: cloud provider failures now fall through to the prepared Kokoro model, then the installed Android TTS engine, before browser speech/text-only fallback. The Android 11+ TTS service visibility query is included in the generated manifest workflow. Privacy and Terms now explain that the installed TTS provider may use its own network service. Physical-device playback and language availability still need testing.
