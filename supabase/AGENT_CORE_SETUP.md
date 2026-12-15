# EJ Nexus Supabase backend

The live Supabase project is fuyhihdqzjydqdpzntkp. The deployed functions are active and their current source is mirrored under supabase/functions/.

## Deployed functions
- ej-ai — active version 11. Shared AI gateway. Gemini primary, OpenRouter free fallback for supported text actions, and Éist speech requests. Provider keys are read from server-side Function Secrets.
- ej-agent — active version 10. Authenticated per-profile Agent Core API, including private call-trigger creation, listing and deletion. Authenticated per-profile Agent Core API, including create/list/cancel/delete operations.
- ej-agent-worker — active version 13. Scheduled job processor, reminder call decisions, four-hour call cooldown and one-time user-created call triggers. Scheduled job processor and proactive review worker. It calls the shared AI gateway.
- ej-live-call — active version 9. WebSocket bridge for authenticated in-app Gemini Live sessions.
- ej-push — active version 12. Push subscription management and scheduled reminder handling.

## Call trigger engine
- `ej_call_triggers` stores one-time scheduled check-ins, important alerts, follow-ups and user-defined triggers. Rows are scoped to the authenticated profile with RLS.
- The worker processes due triggers once per minute, checks the saved calling preference, enforces a four-hour cooldown and sends an incoming-call push invitation. Failed delivery is retried at 15-minute intervals up to three attempts.
- A push-service acceptance is not proof that the phone displayed the notification or that a voice session connected. The user must open and accept the call in EJ Nexus.

## Security rules
- Keep GEMINI_API_KEY, OPENROUTER_API_KEY, EIST_API_KEY, EJ_VAPID_KEYS, and EJ_AGENT_WORKER_SECRET in Supabase Function Secrets only.
- Never copy provider keys, service-role credentials, VAPID private keys or worker secrets into index.html, public GitHub files, or browser storage.
- The website uses only the Supabase publishable key in its public client request headers.
- ej-agent verifies the user's access token and scopes records by the verified Auth user. The worker uses its separate secret.
- Keep Live Voice and push endpoints restricted to the configured origin and their own authentication checks.

## Deployment and verification
A GitHub commit updates the source repository and GitHub Pages, but does not deploy Edge Functions. Deploy a changed function separately through the Supabase Dashboard/CLI after reviewing its code and configuration. Keep the deployed source and repository mirror in sync.

Supabase's current changelog notes that unchanged Edge Function source may be skipped during deployment; compare source checksums/version metadata when verifying a deploy. Secrets become available to deployed functions without embedding them in source. See the official Supabase secrets guide and deployment guide:
https://supabase.com/docs/guides/functions/secrets
https://supabase.com/docs/guides/functions/deploy

## Important limitations
- Free AI and speech quotas are finite and may change. No unlimited free usage is promised.
- Live Voice uses a separate Gemini Live provider connection and does not use Éist TTS.
- Background notifications depend on VAPID setup, browser permission, operating-system behaviour and connectivity.
- A successful deploy/build does not prove that a feature works on every phone.
