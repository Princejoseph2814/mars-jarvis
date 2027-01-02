import * as webpush from "jsr:@negrel/webpush@0.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://princejoseph2814.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const url = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(url, service, { auth: { persistSession: false } });

async function getUser(req: Request) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const client = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false } });
  const { data, error } = await client.auth.getUser(token);
  return error ? null : data.user;
}
function zonedParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const value: Record<string, string> = {};
  for (const part of parts) if (part.type !== "literal") value[part.type] = part.value;
  return { year: Number(value.year), month: Number(value.month), day: Number(value.day), hour: Number(value.hour), minute: Number(value.minute) };
}
function localTimeToUtc(year: number, month: number, day: number, hour: number, minute: number, timeZone: string) {
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let guess = desired;
  for (let i = 0; i < 4; i++) {
    const p = zonedParts(new Date(guess), timeZone);
    const represented = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    const correction = desired - represented;
    if (!correction) break;
    guess += correction;
  }
  return new Date(guess);
}
function nextDailyRun(timeZone: string, localTime: string, after = new Date()) {
  const [hour, minute] = localTime.split(":").map(Number);
  const current = zonedParts(after, timeZone);
  let candidate = localTimeToUtc(current.year, current.month, current.day, hour, minute, timeZone);
  if (candidate.getTime() <= after.getTime()) {
    const tomorrow = new Date(Date.UTC(current.year, current.month - 1, current.day + 1));
    candidate = localTimeToUtc(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth() + 1, tomorrow.getUTCDate(), hour, minute, timeZone);
  }
  return candidate;
}

async function getPushServer() {
  const raw = Deno.env.get("EJ_VAPID_KEYS");
  if (!raw) throw new Error("Web Push is not configured.");
  const keys = await webpush.importVapidKeys(JSON.parse(raw), { extractable: false });
  return await webpush.ApplicationServer.new({ contactInformation: "mailto:ejnexus@github.com", vapidKeys: keys });
}

function base64Url(input: Uint8Array | string) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
let cachedFcmToken = "";
let cachedFcmExpiry = 0;
async function getFcmAccessToken(account: any) {
  if (cachedFcmToken && Date.now() < cachedFcmExpiry - 60_000) return cachedFcmToken;
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64Url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + "." + claim;
  const pem = String(account.private_key || "").replace(/\\n/g, "\n");
  const der = Uint8Array.from(atob(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "")), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + base64Url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Firebase OAuth token exchange failed: " + String(data.error_description || data.error || response.status).slice(0, 250));
  cachedFcmToken = data.access_token;
  cachedFcmExpiry = Date.now() + Number(data.expires_in || 3600) * 1000;
  return cachedFcmToken;
}
function parseFirebaseServiceAccount(raw: string) {
  const source = String(raw || "").replace(/^\uFEFF/, "").trim();
  const candidates = [source];
  // GitHub/Supabase secret editors sometimes add a label or trailing text.
  // Extract exactly one balanced JSON object without logging any secret content.
  const start = source.indexOf("{");
  if (start >= 0) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < source.length; i++) {
      const char = source[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (char === "\\") escaped = true;
        else if (char === '"') inString = false;
      } else if (char === '"') inString = true;
      else if (char === "{") depth++;
      else if (char === "}") {
        depth--;
        if (depth === 0) {
          candidates.push(source.slice(start, i + 1));
          break;
        }
      }
    }
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch { /* Try the extracted JSON object, if present. */ }
  }
  throw new Error("Firebase service account secret is not valid JSON. Re-save the complete Google service-account JSON in EJ_FIREBASE_SERVICE_ACCOUNT.");
}

async function sendFcmToUser(userId: string, payload: Record<string, unknown>) {
  const raw = Deno.env.get("EJ_FIREBASE_SERVICE_ACCOUNT");
  if (!raw) return 0;
  const { data: rows, error } = await admin.from("ej_fcm_tokens").select("id,token").eq("user_id", userId);
  if (error) throw error;
  // Do not parse or validate the optional Firebase secret when this user has
  // no native Android token registered; browser push remains independent.
  if (!rows?.length) return 0;
  const account = parseFirebaseServiceAccount(raw);
  if (!account.project_id || !account.client_email || !account.private_key) throw new Error("Firebase service account secret is incomplete.");
  const accessToken = await getFcmAccessToken(account);
  let sent = 0;
  for (const row of rows) {
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(payload)) {
      if (value !== null && value !== undefined) data[key] = typeof value === "string" ? value : JSON.stringify(value);
    }
    try {
      const response = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`, {
        method: "POST",
        headers: { "Authorization": "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token: row.token,
            data,
            android: { priority: "HIGH", ttl: payload.type === "incoming_call" ? "45s" : "86400s", direct_boot_ok: false },
          },
        }),
      });
      if (response.ok) sent++;
      else {
        const detail = await response.text();
        console.error("[ej-push] FCM delivery failed", { tokenId: row.id, status: response.status, detail: detail.slice(0, 350) });
        if (response.status === 404 || /UNREGISTERED/.test(detail)) {
          await admin.from("ej_fcm_tokens").delete().eq("id", row.id);
        }
      }
    } catch (error) {
      console.error("[ej-push] FCM request failed", { tokenId: row.id, error: String(error).slice(0, 350) });
    }
  }
  return sent;
}
async function sendToUser(userId: string, payload: Record<string, unknown>) {
  const [webResult, fcmResult] = await Promise.allSettled([
    (async () => {
      const { data: rows, error } = await admin.from("ej_push_subscriptions").select("id,subscription").eq("user_id", userId);
      if (error) throw error;
      if (!rows?.length || !Deno.env.get("EJ_VAPID_KEYS")) return 0;
      const server = await getPushServer();
      let sent = 0;
      for (const row of rows) {
        try {
          await server.subscribe(row.subscription).pushTextMessage(JSON.stringify(payload), {});
          sent++;
        } catch (e) {
          const message = String(e);
          console.error("[ej-push] Web Push delivery failed", { subscriptionId: row.id, error: message.slice(0, 350) });
          if (/404|410|gone|not found/i.test(message)) await admin.from("ej_push_subscriptions").delete().eq("id", row.id);
        }
      }
      return sent;
    })(),
    sendFcmToUser(userId, payload),
  ]);
  if (webResult.status === "rejected") console.error("[ej-push] Web Push channel error", String(webResult.reason).slice(0, 350));
  if (fcmResult.status === "rejected") console.error("[ej-push] FCM channel error", String(fcmResult.reason).slice(0, 350));
  return (webResult.status === "fulfilled" ? webResult.value : 0) + (fcmResult.status === "fulfilled" ? fcmResult.value : 0);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  try {
    const body = await req.json();
    const action = String(body.action || "");
    if (action === "agent_notify") {
      if (req.headers.get("authorization") !== "Bearer " + service) return reply({ error: "Unauthorized." }, 401);
      const userId = String(body.user_id || "");
      const title = String(body.title || "EJ Nexus · Jarvis update").slice(0, 100);
      const message = String(body.body || "").slice(0, 300);
      if (!/^[0-9a-f-]{36}$/i.test(userId) || !message) return reply({ error: "Invalid agent notification." }, 400);
      const isCall = body.call === true;
      const callId = isCall ? crypto.randomUUID() : null;
      if (callId) {
        const { error: sessionError } = await admin.from("ej_incoming_call_sessions").insert({ id: callId, user_id: userId, status: "pending" });
        if (sessionError) throw sessionError;
      }
      const count = await sendToUser(userId, {
        type: isCall ? "incoming_call" : "notification",
        title: isCall ? "Incoming call from Jarvis" : title,
        body: isCall ? "Jarvis is calling. Open EJ Nexus to answer." : message,
        url: String(body.url || "./?voice=1").startsWith("./") ? String(body.url || "./?voice=1").slice(0, 180) : "./?voice=1",
        callId,
        tag: isCall ? "ej-incoming-call-" + callId : String(body.tag || "ej-agent-update").slice(0, 100)
      });
      if (callId && count === 0) {
        await admin.from("ej_incoming_call_sessions").update({ status: "expired" }).eq("id", callId).eq("status", "pending");
      }
      return reply({ ok: count > 0, acceptedByPushService: count, type: isCall ? "incoming_call" : "notification", callId });
    }

    if (action === "process_due") {
      if (req.headers.get("authorization") !== "Bearer " + service) return reply({ error: "Unauthorized." }, 401);
      // Recover claims left behind by a crashed worker after ten minutes.
      const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { error: recoveryError } = await admin.from("ej_scheduled_reminders")
        .update({ status: "pending", updated_at: new Date().toISOString() })
        .eq("status", "processing").lt("updated_at", staleBefore);
      if (recoveryError) throw recoveryError;
      const { data: due, error } = await admin.from("ej_scheduled_reminders").select("id,user_id,reminder_id,title,due_at").eq("status", "pending").lte("due_at", new Date().toISOString()).order("due_at").limit(100);
      if (error) throw error;
      let sent = 0;
      for (const item of due || []) {
        try {
          const { data: claimed, error: claimError } = await admin.from("ej_scheduled_reminders")
            .update({ status: "processing", updated_at: new Date().toISOString() })
            .eq("id", item.id).eq("status", "pending").select("id").maybeSingle();
          if (claimError) throw claimError;
          if (!claimed) continue;
          const count = await sendToUser(item.user_id, { title: "EJ Nexus · Jarvis reminder", body: item.title, url: "./?voice=1", reminderText: item.title, tag: "ej-reminder-" + item.reminder_id });
          if (count > 0) {
            await admin.from("ej_scheduled_reminders").update({ status: "sent", sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", item.id).eq("status", "processing");
            sent++;
            console.info("[ej-push] Reminder accepted by push service", { reminderId: item.reminder_id, subscriptionCount: count });
          } else {
            await admin.from("ej_scheduled_reminders").update({ status: "pending", updated_at: new Date().toISOString() }).eq("id", item.id).eq("status", "processing");
            console.warn("[ej-push] Reminder has no registered device subscription", { reminderId: item.reminder_id, userId: item.user_id });
          }
        } catch (error) {
          await admin.from("ej_scheduled_reminders").update({ status: "pending", updated_at: new Date().toISOString() }).eq("id", item.id).eq("status", "processing");
          console.error("[ej-push] Scheduled reminder delivery failed; will retry", { reminderId: item.reminder_id, error: String(error).slice(0, 500) });
        }
      }
      return reply({ ok: true, checked: due?.length || 0, sent });
    }

    const user = await getUser(req);
    if (!user) return reply({ error: "Please reconnect your EJ Nexus device profile and try again." }, 401);

    if (action === "call_decision") {
      const callId = String(body.callId || "");
      const decision = String(body.decision || "");
      if (!/^[0-9a-f-]{36}$/i.test(callId) || !["answered", "declined"].includes(decision)) {
        return reply({ error: "Invalid incoming-call decision." }, 400);
      }
      const { data: updated, error } = await admin.from("ej_incoming_call_sessions")
        .update({ status: decision, responded_at: new Date().toISOString() })
        .eq("id", callId).eq("user_id", user.id).eq("status", "pending")
        .select("id,status").maybeSingle();
      if (error) throw error;
      if (!updated) return reply({ ok: true, alreadyResolved: true });
      return reply({ ok: true, callId: updated.id, status: updated.status });
    }
    if (action === "register_fcm") {
      const token = String(body.token || "");
      if (token.length < 40 || token.length > 4096 || !/^[A-Za-z0-9:_-]+$/.test(token)) return reply({ error: "Invalid Firebase device token." }, 400);
      const { data: existingToken, error: lookupError } = await admin.from("ej_fcm_tokens")
        .select("user_id").eq("token", token).maybeSingle();
      if (lookupError) throw lookupError;
      if (existingToken && existingToken.user_id !== user.id) return reply({ error: "This Android notification token is already linked to another EJ Nexus profile." }, 409);
      const { error } = await admin.from("ej_fcm_tokens").upsert({
        user_id: user.id, token, platform: "android", updated_at: new Date().toISOString()
      }, { onConflict: "token" });
      if (error) throw error;
      return reply({ ok: true, message: "Native Android notifications are registered." });
    }
    if (action === "unregister_fcm") {
      const token = String(body.token || "");
      const { error } = await admin.from("ej_fcm_tokens").delete().eq("user_id", user.id).eq("token", token);
      if (error) throw error;
      return reply({ ok: true });
    }
    if (action === "subscribe") {
      const subscription = body.subscription;
      if (!subscription?.endpoint || !String(subscription.endpoint).startsWith("https://") || !subscription?.keys?.p256dh || !subscription?.keys?.auth) return reply({ error: "Invalid browser push subscription." }, 400);
      // A device endpoint belongs to whoever signed in last; drop any other account's copy first.
      const { error: releaseError } = await admin.from("ej_push_subscriptions").delete().eq("endpoint", subscription.endpoint).neq("user_id", user.id);
      if (releaseError) throw releaseError;
      const { error } = await admin.from("ej_push_subscriptions").upsert({
        user_id: user.id, endpoint: subscription.endpoint, subscription, updated_at: new Date().toISOString()
      }, { onConflict: "endpoint" });
      if (error) throw error;
      return reply({ ok: true, message: "Background notifications are connected." });
    }
    if (action === "unsubscribe") {
      const endpoint = String(body.endpoint || "");
      const { error } = await admin.from("ej_push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
      if (error) throw error;
      return reply({ ok: true });
    }
    if (action === "test") {
      const count = await sendToUser(user.id, { title: "EJ Nexus is connected", body: "Background notifications are ready. Tap to open Jarvis.", url: "./?voice=1", tag: "ej-push-test" });
      console.info("[ej-push] Test push result", { userId: user.id, acceptedByPushService: count });
      return reply({ ok: count > 0, sent: count, acceptedByPushService: count, message: count ? "Push service accepted the test notification. Device display still depends on browser and Android notification settings." : "No registered phone subscription was found." });
    }
    if (action === "sync_daily_briefing") {
      const enabled = body.enabled === true;
      const localTime = String(body.local_time || "08:00");
      const timeZone = String(body.time_zone || "Africa/Lagos");
      if (!/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(localTime)) return reply({ error: "Choose a valid daily briefing time." }, 400);
      try { new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date()); }
      catch { return reply({ error: "The selected time zone is not valid." }, 400); }
      const raw = body.snapshot && typeof body.snapshot === "object" ? body.snapshot : {};
      const count = (value: unknown) => Math.max(0, Math.min(999, Math.floor(Number(value) || 0)));
      const snapshot = {
        open_tasks: count(raw.open_tasks),
        overdue_reminders: count(raw.overdue_reminders),
        reminders_today: count(raw.reminders_today),
        events_today: count(raw.events_today),
      };
      if (enabled) {
        const [web, native] = await Promise.all([
          admin.from("ej_push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", user.id),
          admin.from("ej_fcm_tokens").select("id", { count: "exact", head: true }).eq("user_id", user.id),
        ]);
        if (web.error) throw web.error;
        if (native.error) throw native.error;
        if (!(Number(web.count || 0) + Number(native.count || 0))) return reply({ error: "Enable Background push on this device first, then turn on the daily briefing." }, 409);
      }
      const nextRun = enabled ? nextDailyRun(timeZone, localTime).toISOString() : null;
      const { error } = await admin.from("ej_daily_briefing_schedules").upsert({
        user_id: user.id, enabled, local_time: localTime, time_zone: timeZone,
        snapshot, next_run_at: nextRun, attempt_count: 0, last_error: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (error) throw error;
      return reply({ ok: true, enabled, next_run_at: nextRun });
    }
    if (action === "sync_reminders") {
      const reminders = Array.isArray(body.reminders) ? body.reminders.slice(0, 300) : [];
      const { data: existing, error: readError } = await admin.from("ej_scheduled_reminders").select("reminder_id,status").eq("user_id", user.id);
      if (readError) throw readError;
      // Permanently retire the duplicate reminder that repeatedly resurfaced from old device/Drive backups.
      const retiredText = (value: unknown) => String(value || "").normalize("NFKC").replace(/[.!?]+$/g, "").trim().toLowerCase() === "continue my work";
      const { error: retiredCancelError } = await admin.from("ej_scheduled_reminders")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("user_id", user.id).ilike("title", "continue my work")
        .in("status", ["pending", "processing", "sent"]);
      if (retiredCancelError) throw retiredCancelError;
      const sentIds = new Set((existing || []).filter((x: any) => x.status === "sent").map((x: any) => x.reminder_id));
      const active = reminders.filter((r: any) => r && r.id && r.text && !retiredText(r.text) && Number.isFinite(Number(r.due)) && !r.done && !r.fired && Number(r.due) > Date.now() && !sentIds.has(String(r.id)));
      const keep = active.map((r: any) => String(r.id));
      let cancel = admin.from("ej_scheduled_reminders").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("user_id", user.id).eq("status", "pending");
      if (keep.length) cancel = cancel.not("reminder_id", "in", "(" + keep.map((x: string) => '"' + x.replace(/"/g, '""') + '"').join(",") + ")");
      const { error: cancelError } = await cancel;
      if (cancelError) throw cancelError;
      if (active.length) {
        const rows = active.map((r: any) => ({ user_id: user.id, reminder_id: String(r.id), title: String(r.text).slice(0, 500), due_at: new Date(Number(r.due)).toISOString(), status: "pending", updated_at: new Date().toISOString() }));
        const { error } = await admin.from("ej_scheduled_reminders").upsert(rows, { onConflict: "user_id,reminder_id", ignoreDuplicates: true });
        if (error) throw error;
      }
      return reply({ ok: true, synced: active.length });
    }
    return reply({ error: "Unknown push action." }, 400);
  } catch (error) {
    return reply({ error: String(error instanceof Error ? error.message : error).slice(0, 500) }, 500);
  }
});
