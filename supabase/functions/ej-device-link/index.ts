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
      const { error: seenError } = await admin.from("ej_link_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", deviceId);
      if (seenError) throw seenError;
      if (action === "poll") {
        const supported = Array.isArray(body?.capabilities)
          ? body.capabilities.filter((x: unknown) => ["open_url","show_notification","ping","launch_app","system_info"].includes(String(x)))
          : ["open_url","show_notification","ping"];
        if (!supported.length) return json({ ok: true, commands: [] });
        const expiryCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { error: expiryError } = await admin.from("ej_link_commands")
          .update({ status: "failed", completed_at: new Date().toISOString(), result: "Expired: device did not complete this command within 24 hours." })
          .eq("device_id", deviceId).in("status", ["queued", "received"]).lt("created_at", expiryCutoff);
        if (expiryError) throw expiryError;
        const { data, error: readError } = await admin.from("ej_link_commands")
          .select("id,command_type,payload,created_at").eq("device_id", deviceId)
          .eq("status", "queued").in("command_type", supported)
          .order("created_at", { ascending: true }).limit(5);
        if (readError) throw readError;
        const ids = (data || []).map((x: any) => x.id);
        let commands: any[] = [];
        if (ids.length) {
          // Claim only rows that are still queued. Concurrent polls cannot deliver the same command twice.
          const { data: claimed, error: claimError } = await admin.from("ej_link_commands")
            .update({ status: "received", received_at: new Date().toISOString() })
            .in("id", ids).eq("status", "queued").select("id");
          if (claimError) throw claimError;
          const claimedIds = new Set((claimed || []).map((x: any) => x.id));
          commands = (data || []).filter((x: any) => claimedIds.has(x.id));
        }
        return json({ ok: true, commands });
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


    // Location uploads are authenticated by the existing per-device secret.
    // The secret is never exposed to another user; only approved viewers can read locations.

    if (action === "location_stop") {
      const deviceId = String(body?.deviceId || "");
      const secret = String(body?.deviceSecret || "");
      if (!deviceId || secret.length < 32) return json({ error: "This device is not registered securely." }, 401);
      const { data: device, error: deviceError } = await admin.from("ej_link_devices")
        .select("id,secret_hash,revoked_at").eq("id", deviceId).maybeSingle();
      if (deviceError || !device || device.revoked_at || await sha256(secret) !== device.secret_hash)
        return json({ error: "Device authorization expired. Reconnect this device." }, 401);
      const { error } = await admin.from("ej_live_locations").delete().eq("device_id", deviceId);
      if (error) throw error;
      return json({ ok: true, sharing: false });
    }

    if (action === "location_update") {
      const deviceId = String(body?.deviceId || "");
      const secret = String(body?.deviceSecret || "");
      const latitude = Number(body?.latitude);
      const longitude = Number(body?.longitude);
      const accuracy = Number(body?.accuracy);
      if (!deviceId || secret.length < 32) return json({ error: "This device is not registered securely." }, 401);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)
        return json({ error: "The location coordinates are invalid." }, 400);
      const { data: device, error: deviceError } = await admin.from("ej_link_devices")
        .select("id,owner_email,secret_hash,revoked_at").eq("id", deviceId).maybeSingle();
      if (deviceError || !device || device.revoked_at || await sha256(secret) !== device.secret_hash)
        return json({ error: "Device authorization expired. Reconnect this device." }, 401);
      const { count, error: shareError } = await admin.from("ej_location_shares")
        .select("id", { count: "exact", head: true }).eq("owner_email", device.owner_email).eq("active", true);
      if (shareError) throw shareError;
      if (!count) {
        await admin.from("ej_live_locations").delete().eq("device_id", deviceId);
        return json({ ok: true, sharing: false });
      }
      const { error: saveError } = await admin.from("ej_live_locations").upsert({
        device_id: deviceId, owner_email: device.owner_email, latitude, longitude,
        accuracy_m: Number.isFinite(accuracy) ? Math.max(0, Math.min(accuracy, 100000)) : null,
        captured_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      }, { onConflict: "device_id" });
      if (saveError) throw saveError;
      await admin.from("ej_link_devices").update({ last_seen_at: new Date().toISOString() }).eq("id", deviceId);
      return json({ ok: true, sharing: true });
    }

    const identity = await googleIdentity(String(body?.googleToken || ""));

    if (action === "location_code" || action === "location_rotate_code") {
      let code = "";
      if (action === "location_code") {
        const { data: existing, error } = await admin.from("ej_location_codes").select("code_value").eq("owner_email", identity.email).maybeSingle();
        if (error) throw error;
        if (existing?.code_value) code = existing.code_value;
      }
      if (!code) {
        const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const bytes = new Uint8Array(12); crypto.getRandomValues(bytes);
        const raw = [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
        code = "EJ-" + raw.slice(0,4) + "-" + raw.slice(4,8) + "-" + raw.slice(8,12);
        const { error } = await admin.from("ej_location_codes").upsert({
          owner_email: identity.email, code_value: code, code_hash: await sha256(raw),
          updated_at: new Date().toISOString(),
        }, { onConflict: "owner_email" });
        if (error) throw error;
      }
      return json({ ok: true, code });
    }

    if (action === "location_request") {
      const rawCode = String(body?.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (rawCode.length !== 12) return json({ error: "Enter a valid EJ tracking code." }, 400);
      const { data: owner, error: ownerError } = await admin.from("ej_location_codes")
        .select("owner_email").eq("code_hash", await sha256(rawCode)).maybeSingle();
      if (ownerError) throw ownerError;
      if (!owner) return json({ error: "That EJ tracking code was not found. Check it and try again." }, 404);
      if (owner.owner_email === identity.email) return json({ error: "You cannot track your own account using its code." }, 400);
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count: requestCount, error: rateError } = await admin.from("ej_location_requests")
        .select("id", { count: "exact", head: true }).eq("requester_email", identity.email).gte("created_at", hourAgo);
      if (rateError) throw rateError;
      if ((requestCount || 0) >= 10) return json({ error: "Too many code attempts. Try again later." }, 429);
      const now = new Date().toISOString();
      const { error: shareError } = await admin.from("ej_location_shares").upsert({
        owner_email: owner.owner_email, viewer_email: identity.email, active: true,
        updated_at: now,
      }, { onConflict: "owner_email,viewer_email" });
      if (shareError) throw shareError;
      const { error: requestError } = await admin.from("ej_location_requests").upsert({
        owner_email: owner.owner_email, requester_email: identity.email, requester_name: identity.name,
        status: "approved", created_at: now, updated_at: now,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }, { onConflict: "owner_email,requester_email" });
      if (requestError) throw requestError;
      return json({ ok: true, approved: true, message: "Tracking code accepted. You can view the latest location whenever the owner has live sharing enabled on a linked device." });
    }

    if (action === "location_requests") {
      const { data, error } = await admin.from("ej_location_requests")
        .select("id,requester_email,requester_name,created_at,expires_at")
        .eq("owner_email", identity.email).eq("status", "pending").gt("expires_at", new Date().toISOString())
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return json({ ok: true, requests: data || [] });
    }

    if (action === "location_respond") {
      const requestId = String(body?.requestId || "");
      const decision = body?.decision === "approve" ? "approve" : "deny";
      const { data: request, error: requestError } = await admin.from("ej_location_requests")
        .select("id,owner_email,requester_email,status,expires_at").eq("id", requestId)
        .eq("owner_email", identity.email).eq("status", "pending").maybeSingle();
      if (requestError) throw requestError;
      if (!request || new Date(request.expires_at).getTime() <= Date.now()) return json({ error: "This request has expired or is no longer pending." }, 404);
      const { error: updateError } = await admin.from("ej_location_requests")
        .update({ status: decision === "approve" ? "approved" : "denied", updated_at: new Date().toISOString() })
        .eq("id", requestId).eq("owner_email", identity.email).eq("status", "pending");
      if (updateError) throw updateError;
      if (decision === "approve") {
        const { error } = await admin.from("ej_location_shares").upsert({
          owner_email: identity.email, viewer_email: request.requester_email, active: true, updated_at: new Date().toISOString(),
        }, { onConflict: "owner_email,viewer_email" });
        if (error) throw error;
      }
      return json({ ok: true, decision });
    }

    if (action === "location_shares") {
      const [{ data: sharing, error: sharingError }, { data: sharedWithMe, error: viewerError }] = await Promise.all([
        admin.from("ej_location_shares").select("viewer_email,created_at,updated_at").eq("owner_email", identity.email).eq("active", true).order("created_at", { ascending: false }),
        admin.from("ej_location_shares").select("owner_email,created_at,updated_at").eq("viewer_email", identity.email).eq("active", true).order("created_at", { ascending: false }),
      ]);
      if (sharingError) throw sharingError;
      if (viewerError) throw viewerError;
      return json({ ok: true, sharing: sharing || [], sharedWithMe: sharedWithMe || [] });
    }

    if (action === "location_revoke") {
      const viewerEmail = String(body?.viewerEmail || "").trim().toLowerCase();
      if (!viewerEmail || viewerEmail === identity.email) return json({ error: "Choose a valid person to revoke." }, 400);
      const { error } = await admin.from("ej_location_shares").update({ active: false, updated_at: new Date().toISOString() })
        .eq("owner_email", identity.email).eq("viewer_email", viewerEmail).eq("active", true);
      if (error) throw error;
      await admin.from("ej_location_requests").update({ status: "revoked", updated_at: new Date().toISOString() })
        .eq("owner_email", identity.email).eq("requester_email", viewerEmail);
      const { count, error: countError } = await admin.from("ej_location_shares")
        .select("id", { count: "exact", head: true }).eq("owner_email", identity.email).eq("active", true);
      if (countError) throw countError;
      if (!count) await admin.from("ej_live_locations").delete().eq("owner_email", identity.email);
      return json({ ok: true });
    }

    if (action === "location_read") {
      const { data: grants, error: grantsError } = await admin.from("ej_location_shares")
        .select("owner_email,created_at").eq("viewer_email", identity.email).eq("active", true);
      if (grantsError) throw grantsError;
      const owners = (grants || []).map((x: any) => x.owner_email);
      if (!owners.length) return json({ ok: true, locations: [] });
      const freshAfter = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const { data: locations, error: locationError } = await admin.from("ej_live_locations")
        .select("owner_email,latitude,longitude,accuracy_m,captured_at,device_id")
        .in("owner_email", owners).gte("updated_at", freshAfter).order("updated_at", { ascending: false });
      if (locationError) throw locationError;
      return json({ ok: true, locations: locations || [], approvedOwners: owners });
    }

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
      // device_key is globally unique. Reuse the same row when a user re-links
      // a previously revoked browser instead of attempting a duplicate insert.
      const { data: existing, error: lookupError } = await admin.from("ej_link_devices")
        .select("id,owner_email").eq("device_key", deviceKey).maybeSingle();
      if (lookupError) throw lookupError;
      let deviceId: string;
      if (existing?.id) {
        if (String(existing.owner_email || "").toLowerCase() !== identity.email)
          return json({ error: "This browser is already registered to another Google account. Unlink it from that account before switching accounts here." }, 409);
        const { error } = await admin.from("ej_link_devices")
          .update({ device_name: name, platform, secret_hash: secretHash, last_seen_at: new Date().toISOString(), revoked_at: null })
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