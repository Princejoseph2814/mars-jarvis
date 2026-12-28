# EJ Nexus — Remaining Tasks: Audit and Status

Audit date: 2026-12-28. Status key: **Done** (built and verified), **Partial** (built, not fully verified or missing parts), **Missing** (not built), **Unverified** (code exists, behaviour not tested on a device).

Nothing in this record has been tested on an Android phone. Items marked Unverified need a device test before they count as fixed.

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
| 9 | Android App | Partial | Flutter WebView host in `mobile/` with native speech recognition, camera/file picker, accessibility Pilot and optional Firebase notifications; version 1.0.2+3 build started in workflow run #79 (PR #102) | This is not a full native rewrite; release APK build and installed-phone tests remain; Firebase push needs owner-managed config |
| 10 | Agent Core | Partial | `ej-agent` actions (jobs, memories, preferences, call triggers) | Multi-step planning; confirmation before sensitive actions; clarification prompts; purchase code confirmed absent in app, server and mobile (audit 2026-12-28; mobile policy comment in MainActivity.kt) |
| 11 | Study Hub | Partial | Activities up to 100 questions; in-app study panel (PR #56); flashcards, quiz, notes, timed exam | No OCR code found in repo (audit 2026-12-28); document-based questions missing; accuracy and explanation quality unverified |
| 12 | Offline AI | Missing | Offline detection; attempts ordering when offline | No local model; no offline conversation access; no queued-task sync |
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
- Android package version bumped to 1.0.2+3 and mobile documentation corrected to describe the actual WebView host/native bridge (PR #102); release build workflow run #79 is pending.

## Outstanding, in priority order
1. Area 2: test the voice recovery, chat failover and barge-in changes on an Android phone.
3. Area 3: Bing RSS not found in app code (audit 2026-12-28); server provider list still to be re-checked.
4. Area 10: confirm purchase code is absent; add confirmation before sensitive actions.
5. Area 1: monitor provider success/latency logs and tune the order from real traffic; verify stream failover on device.
6. Area 11: implement OCR for study scans; add document-based questions.
7. Area 4 and 5: verify device pairing and reconnect on a phone.
8. Area 6: verify calls on a phone.
9. Areas 7, 8, 13, 15: verify on device and fix what fails.
10. Area 9: native Android build (Flutter SDK required).
11. Area 12: offline AI (needs a decision on a local model).

## Constraints from the brief
- Do not change the approved Orb Home design, branding, colours, or animations.
- Do not add purchase features.
- Do not require ordinary users to supply API keys.
- The `ej-ai` CORS change is deferred until the mobile origin is confirmed (the Flutter client is not browser-bound).
