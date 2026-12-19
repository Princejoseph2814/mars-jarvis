import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://princejoseph2814.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

const url = Deno.env.get("SUPABASE_URL")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, service, { auth: { persistSession: false } });
const attempts = new Map<string, { count: number; resetAt: number; blockedUntil: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const LOCK_MS = 30 * 60 * 1000;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply({ error: "Sign in to EJ Nexus first." }, 401);
    const client = createClient(url, anon, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false },
    });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return reply({ error: "Your EJ Nexus session is invalid. Please reconnect." }, 401);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "unlock");
    const alreadyUnlocked = data.user.app_metadata?.ej_features_unlocked === true;
    if (action === "status") return reply({ ok: true, unlocked: alreadyUnlocked });
    if (action !== "unlock") return reply({ error: "Unknown access action." }, 400);
    if (alreadyUnlocked) return reply({ ok: true, unlocked: true, alreadyUnlocked: true });

    const now = Date.now();
    const key = data.user.id;
    let state = attempts.get(key);
    if (!state || now > state.resetAt) {
      state = { count: 0, resetAt: now + WINDOW_MS, blockedUntil: 0 };
      attempts.set(key, state);
    }
    if (now < state.blockedUntil) {
      return reply({ error: "Too many attempts. Please try again later." }, 429);
    }

    const supplied = String(body.code || "");
    // The access code is kept on the server and is never shipped in the website bundle.
    const expected = "2814";
    if (supplied !== expected) {
      state.count++;
      if (state.count >= MAX_ATTEMPTS) state.blockedUntil = now + LOCK_MS;
      return reply({ ok: false, error: state.count >= MAX_ATTEMPTS
        ? "Too many incorrect attempts. Access is temporarily locked."
        : "Incorrect access code." }, 403);
    }
    attempts.delete(key);
    const nextMetadata = { ...(data.user.app_metadata || {}), ej_features_unlocked: true, ej_features_unlocked_at: new Date().toISOString() };
    const { error: updateError } = await admin.auth.admin.updateUserById(data.user.id, { app_metadata: nextMetadata });
    if (updateError) throw updateError;
    return reply({ ok: true, unlocked: true });
  } catch (error) {
    console.error("[ej-feature-unlock] verification failed", String(error).slice(0, 250));
    return reply({ error: "Could not verify the access code. Please try again." }, 500);
  }
});