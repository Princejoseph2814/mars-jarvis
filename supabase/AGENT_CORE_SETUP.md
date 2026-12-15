# EJ Nexus Agent Core (first backend stage)

This is the first server-side foundation for background tasks. It does not yet place phone calls or send push notifications.

## What it adds
- Private per-user background jobs in `public.ej_agent_jobs`.
- An authenticated API to create, list and cancel jobs.
- A scheduled worker that claims due jobs and asks the server-held Gemini key to complete them.
- The Gemini key remains in Supabase Function Secrets.

The frontend is not connected to this API yet. Existing local tasks and reminders are unchanged.

## Supabase setup (manual)
1. In Supabase, open **SQL Editor** and run the contents of `supabase/migrations/202612150001_agent_core.sql`.
2. Deploy Edge Function `ej-agent` from `supabase/functions/ej-agent/index.ts`.
3. Deploy Edge Function `ej-agent-worker` from `supabase/functions/ej-agent-worker/index.ts`.
4. Ensure the Edge Function secrets include the automatically supplied `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and existing `GEMINI_API_KEY`.
5. Add a new secret named `EJ_AGENT_WORKER_SECRET` with a long random value. Keep it private.
6. Configure Supabase Cron to POST once per minute to `/functions/v1/ej-agent-worker` with header `Authorization: Bearer YOUR_EJ_AGENT_WORKER_SECRET` and `Content-Type: application/json`, with body `{}`.

Do not put the service-role key, Gemini key or worker secret in `index.html`.

## Important
- The API requires a Supabase Auth access token. The next frontend step will create a private anonymous EJ Nexus profile so ordinary users do not need to register or provide an API key.
- Anonymous profiles are tied to the browser/device until an account-linking flow is added. Clearing browser data can make an anonymous profile unrecoverable.
- The worker currently generates and saves task results only. Browser push delivery, scheduled phone calls, live two-way calling, and integrations are later stages.
- The worker must be scheduled in Supabase; merely committing these files to GitHub does not deploy them to Supabase.
