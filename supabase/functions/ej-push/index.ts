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
async function getPushServer() {
  const raw = Deno.env.get("EJ_VAPID_KEYS");
  if (!raw) throw new Error("Background push is not configured yet. The owner must add the private VAPID key in Supabase Function Secrets.");
  const keys = await webpush.importVapidKeys(JSON.parse(raw), { extractable: false });
  return await webpush.ApplicationServer.new({ contactInformation: "mailto:ejnexus@github.com", vapidKeys: keys });
}
async function sendToUser(userId: string, payload: Record<string, unknown>) {
  const { data: rows, error } = await admin.from("ej_push_subscriptions").select("id,subscription").eq("user_id", userId);
  if (error) throw error;
  if (!rows?.length) return 0;
  const server = await getPushServer();
  let sent = 0;
  for (const row of rows) {
    try {
      await server.subscribe(row.subscription).pushTextMessage(JSON.stringify(payload), {});
      sent++;
    } catch (e) {
      const message = String(e);
      console.error("[ej-push] Web Push delivery failed", { subscriptionId: row.id, error: message.slice(0, 500) });
      if (/404|410|gone|not found/i.test(message)) await admin.from("ej_push_subscriptions").delete().eq("id", row.id);
    }
  }
  return sent;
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
      const count = await sendToUser(userId, {
        type: isCall ? "incoming_call" : "notification",
        title: isCall ? "Incoming call from Jarvis" : title,
        body: isCall ? "Jarvis is calling. Open EJ Nexus to answer." : message,
        url: "./?voice=1",
        callId,
        tag: isCall ? "ej-incoming-call-" + callId : String(body.tag || "ej-agent-update").slice(0, 100)
      });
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

    if (action === "subscribe") {
      const subscription = body.subscription;
      if (!subscription?.endpoint || !String(subscription.endpoint).startsWith("https://") || !subscription?.keys?.p256dh || !subscription?.keys?.auth) return reply({ error: "Invalid browser push subscription." }, 400);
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
