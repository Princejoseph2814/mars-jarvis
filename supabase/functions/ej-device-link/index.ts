import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const ORIGIN = "https://princejoseph2814.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function googleIdentity(token: string) {
  if (!token || token.length < 20 || token.length > 10000) throw new Error("Connect your Google account in Device Link first.");
  const response = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Google could not verify this sign-in. Tap Connect Google account and try again.");
  const data = await response.json();
  const email = String(data?.email || "").trim().toLowerCase();
  if (!email || !email.includes("@") || data?.email_verified !== true) throw new Error("Google did not provide a verified account email. Reconnect and grant email permission.");
  return { email, name: String(data?.name || "") };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required." }, 405);
  if (req.headers.get("origin") !== ORIGIN) return json({ error: "Untrusted website origin." }, 403);

  try {
    const body = await req.json();
    const action = String(body?.action || "");
    const url = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) throw new Error("Device Link server configuration is incomplete.");
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    if (action === "poll" || action === "ack") {
      const deviceId = String(body?.deviceId || "");
      const secret = String(body?.deviceSecret || "");
      if (!deviceId || secret.length < 32) return json({ error: "This device is not registered securely." }, 401);
      const { data: device, error } = await admin.from("ej_link_devices")
        .select("id,secret_hash,revoked_at").eq("id", deviceId).maybeSingle();
      if (error || !device || device.revoked_at || await sha256(secret) !== device.secret_hash)
        return json({ error: "Device authorization expired. Reconnect this device." }, 401);
      await admin.from("ej_link_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", deviceId);
      if (action === "poll") {
        const supported = Array.isArray(body?.capabilities)
          ? body.capabilities.filter((x: unknown) => ["open_url","show_notification","ping","launch_app","system_info"].includes(String(x)))
          : ["open_url","show_notification","ping"];
        if (!supported.length) return json({ ok: true, commands: [] });
        const { data, error: readError } = await admin.from("ej_link_commands")
          .select("id,command_type,payload,created_at").eq("device_id", deviceId)
          .eq("status", "queued").in("command_type", supported)
          .order("created_at", { ascending: true }).limit(5);
        if (readError) throw readError;
        const ids = (data || []).map((x: any) => x.id);
        if (ids.length) await admin.from("ej_link_commands").update({ status: "received", received_at: new Date().toISOString() }).in("id", ids);
        return json({ ok: true, commands: data || [] });
      }
      const commandId = String(body?.commandId || "");
      const status = body?.status === "failed" ? "failed" : "completed";
      const { error: ackError } = await admin.from("ej_link_commands")
        .update({ status, completed_at: new Date().toISOString(), result: String(body?.result || "").slice(0, 500) })
        .eq("id", commandId).eq("device_id", deviceId).eq("status", "received");
      if (ackError) throw ackError;
      return json({ ok: true });
    }

    // Renew a device that still holds its valid secret. This avoids needing a fresh Google sign-in token.
    if (action === "register" && String(body?.deviceSecret || "").length >= 32) {
      const renewKey = String(body?.deviceKey || "");
      if (/^[a-zA-Z0-9-]{16,80}$/.test(renewKey)) {
        const { data: rows } = await admin.from("ej_link_devices")
          .select("id,owner_email,secret_hash").eq("device_key", renewKey).is("revoked_at", null).limit(5);
        const givenHash = await sha256(String(body.deviceSecret));
        const known = (rows || []).find((row: any) => row.secret_hash === givenHash);
        if (known) {
          const newSecret = crypto.randomUUID() + crypto.randomUUID();
          const { error: renewError } = await admin.from("ej_link_devices")
            .update({ secret_hash: await sha256(newSecret), last_seen_at: new Date().toISOString() }).eq("id", known.id);
          if (renewError) throw renewError;
          return json({ ok: true, deviceId: known.id, deviceSecret: newSecret, email: known.owner_email });
        }
      }
    }

    const identity = await googleIdentity(String(body?.googleToken || ""));
    if (action === "list") {
      const { data, error } = await admin.from("ej_link_devices")
        .select("id,device_name,platform,created_at,last_seen_at")
        .eq("owner_email", identity.email).is("revoked_at", null).order("created_at", { ascending: true });
      if (error) throw error;
      return json({ ok: true, email: identity.email, devices: data || [] });
    }

    if (action === "register") {
      const deviceKey = String(body?.deviceKey || "");
      const name = String(body?.deviceName || "").trim().slice(0, 80);
      const allowed = ["android","ios","windows","macos","linux","chromeos","web","other"];
      const platform = allowed.includes(body?.platform) ? body.platform : "other";
      if (!/^[a-zA-Z0-9-]{16,80}$/.test(deviceKey) || !name) return json({ error: "Device details are incomplete." }, 400);
      const secret = crypto.randomUUID() + crypto.randomUUID();
      const secretHash = await sha256(secret);
      const { data: existing } = await admin.from("ej_link_devices")
        .select("id").eq("owner_email", identity.email).eq("device_key", deviceKey).is("revoked_at", null).maybeSingle();
      let deviceId: string;
      if (existing?.id) {
        const { error } = await admin.from("ej_link_devices")
          .update({ device_name: name, platform, secret_hash: secretHash, last_seen_at: new Date().toISOString() })
          .eq("id", existing.id);
        if (error) throw error;
        deviceId = existing.id;
      } else {
        const { data, error } = await admin.from("ej_link_devices").insert({
          owner_email: identity.email, device_key: deviceKey, device_name: name,
          platform, secret_hash: secretHash, last_seen_at: new Date().toISOString(),
        }).select("id").single();
        if (error) throw error;
        deviceId = data.id;
      }
      return json({ ok: true, deviceId, deviceSecret: secret, email: identity.email });
    }

    if (action === "send") {
      const deviceId = String(body?.deviceId || "");
      const commandType = String(body?.commandType || "");
      const payload = body?.payload && typeof body.payload === "object" ? body.payload : {};
      if (!["open_url","show_notification","ping","launch_app","system_info"].includes(commandType)) return json({ error: "That command is not supported." }, 400);
      if (commandType === "open_url") {
        let target: URL;
        try { target = new URL(String(payload.url || "")); } catch { return json({ error: "Enter a valid web address." }, 400); }
        if (!["https:","http:"].includes(target.protocol)) return json({ error: "Only web links can be opened remotely." }, 400);
        payload.url = target.toString();
      }
      if (commandType === "launch_app") {
        const app = String(payload.app || "");
        if (!["calculator","text_editor","file_manager"].includes(app)) return json({ error: "That application is not on the approved launch list." }, 400);
        payload.app = app;
      }
      if (commandType === "show_notification") {
        payload.title = String(payload.title || "EJ Nexus").slice(0, 80);
        payload.message = String(payload.message || "").slice(0, 240);
      }
      const { data: device, error: deviceError } = await admin.from("ej_link_devices")
        .select("id").eq("id", deviceId).eq("owner_email", identity.email).is("revoked_at", null).maybeSingle();
      if (deviceError || !device) return json({ error: "That device is not linked to this account." }, 404);
      const { data, error } = await admin.from("ej_link_commands").insert({
        device_id: deviceId, owner_email: identity.email, command_type: commandType, payload,
      }).select("id,status").single();
      if (error) throw error;
      return json({ ok: true, command: data });
    }

    if (action === "revoke") {
      const deviceId = String(body?.deviceId || "");
      const { error } = await admin.from("ej_link_devices")
        .update({ revoked_at: new Date().toISOString() }).eq("id", deviceId).eq("owner_email", identity.email).is("revoked_at", null);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: "Unknown Device Link action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Device Link request failed.";
    return json({ error: message }, 400);
  }
});