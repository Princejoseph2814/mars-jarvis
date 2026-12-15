// EJ Nexus Agent Core API. All records are scoped to the verified Supabase Auth identity.
const cors = {
  "Access-Control-Allow-Origin": "https://princejoseph2814.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Agent Core is not configured on the server." }, 503);
  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json({ error: "Sign in to your EJ Nexus profile first." }, 401);
  const identity = await fetch(url + "/auth/v1/user", { headers: { apikey: anon, Authorization: authorization } });
  if (!identity.ok) return json({ error: "Your EJ Nexus session has expired. Reconnect your profile." }, 401);
  const user = await identity.json();
  if (!user?.id) return json({ error: "Could not verify your EJ Nexus profile." }, 401);
  let body: Record<string, unknown>;
  try { body = await req.json(); if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(); }
  catch { return json({ error: "Invalid request." }, 400); }
  const db = (path: string, init: RequestInit = {}) => fetch(url + "/rest/v1/" + path, {
    ...init,
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const action = body.action;
  if (action === "preferences_get") {
    const seed = await db("ej_agent_preferences?on_conflict=owner_id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify({ owner_id: user.id, independence: "high", calling_preference: "important", autonomous_enabled: true }),
    });
    if (!seed.ok) return json({ error: "Could not initialise Agent Core preferences." }, 502);
    const response = await db("ej_agent_preferences?select=independence,calling_preference,autonomous_enabled,updated_at&owner_id=eq." + encodeURIComponent(user.id) + "&limit=1");
    const data = await response.json().catch(() => []);
    if (!response.ok) return json({ error: "Could not load Agent Core preferences." }, 502);
    return json({ preferences: data[0] || { independence: "high", calling_preference: "important", autonomous_enabled: true } });
  }
  if (action === "preferences_save") {
    const independence = String(body.independence || "");
    const calling = String(body.calling_preference || "");
    const enabled = body.autonomous_enabled !== false;
    if (!["limited", "high", "maximum"].includes(independence) || !["important", "anytime", "scheduled"].includes(calling))
      return json({ error: "Invalid Agent Core preferences." }, 400);
    const response = await db("ej_agent_preferences?on_conflict=owner_id", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({ owner_id: user.id, independence, calling_preference: calling, autonomous_enabled: enabled, updated_at: new Date().toISOString() }),
    });
    const data = await response.json().catch(() => []);
    return response.ok ? json({ preferences: Array.isArray(data) ? data[0] : data, saved: true }) : json({ error: "Could not save Agent Core preferences." }, 502);
  }
  if (action === "list") {
    const response = await db("ej_agent_jobs?select=id,job_type,title,instructions,due_at,status,result,last_error,created_at,completed_at&order=created_at.desc&limit=50&owner_id=eq." + encodeURIComponent(user.id));
    const data = await response.json().catch(() => []);
    return response.ok ? json({ jobs: data }) : json({ error: "Could not load your agent tasks." }, 502);
  }
  if (action === "create") {
    const title = String(body.title || "").trim().slice(0, 160);
    const instructions = String(body.instructions || "").trim().slice(0, 12000);
    const jobType = ["task", "research", "reminder"].includes(String(body.job_type)) ? String(body.job_type) : "task";
    const dueAt = body.due_at ? new Date(String(body.due_at)) : new Date();
    if (!title || !instructions || !Number.isFinite(dueAt.getTime())) return json({ error: "Add a title, instructions and a valid due date." }, 400);
    if (dueAt.getTime() > Date.now() + 366 * 86400000) return json({ error: "Schedule a task within the next 12 months." }, 400);
    const response = await db("ej_agent_jobs", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: user.id, job_type: jobType, title, instructions, due_at: dueAt.toISOString() }) });
    const data = await response.json().catch(() => []);
    return response.ok ? json({ job: Array.isArray(data) ? data[0] : data }) : json({ error: "Could not save this agent task." }, 502);
  }
  if (action === "cancel") {
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid task ID." }, 400);
    const response = await db("ej_agent_jobs?id=eq." + encodeURIComponent(id) + "&owner_id=eq." + encodeURIComponent(user.id) + "&status=eq.pending", {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "cancelled", updated_at: new Date().toISOString() }),
    });
    const data = await response.json().catch(() => []);
    return response.ok ? json({ cancelled: Array.isArray(data) && data.length > 0 }) : json({ error: "Could not cancel this task." }, 502);
  }
  if (action === "delete") {
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid task ID." }, 400);
    const response = await db("ej_agent_jobs?id=eq." + encodeURIComponent(id) + "&owner_id=eq." + encodeURIComponent(user.id), {
      method: "DELETE", headers: { Prefer: "return=representation" },
    });
    const data = await response.json().catch(() => []);
    return response.ok ? json({ deleted: Array.isArray(data) && data.length > 0 }) : json({ error: "Could not delete this background task." }, 502);
  }

  if (action === "call_triggers_list") {
    const response = await db("ej_call_triggers?select=id,trigger_type,title,condition_text,trigger_at,enabled,last_fired_at,created_at&owner_id=eq." + encodeURIComponent(user.id) + "&order=trigger_at.asc&limit=50");
    const data = await response.json().catch(() => []);
    return response.ok ? json({ triggers: data }) : json({ error: "Could not load your call triggers." }, 502);
  }
  if (action === "call_trigger_create") {
    const title = String(body.title || "").trim().slice(0, 160), triggerType = String(body.trigger_type || ""), conditionText = String(body.condition_text || "").trim().slice(0, 1000), triggerAt = new Date(String(body.trigger_at || ""));
    if (!title || !["scheduled_checkin","urgent_alert","follow_up","custom"].includes(triggerType) || !Number.isFinite(triggerAt.getTime())) return json({ error: "Add a title, trigger type and valid date/time." }, 400);
    if (triggerAt.getTime() < Date.now() - 60000 || triggerAt.getTime() > Date.now() + 366 * 86400000) return json({ error: "Choose a time between now and the next 12 months." }, 400);
    const response = await db("ej_call_triggers", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify({ owner_id: user.id, trigger_type: triggerType, title, condition_text: conditionText, trigger_at: triggerAt.toISOString() }) });
    const data = await response.json().catch(() => []);
    return response.ok ? json({ trigger: Array.isArray(data) ? data[0] : data }) : json({ error: "Could not save this call trigger." }, 502);
  }
  if (action === "call_trigger_delete") {
    const id = String(body.id || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid trigger ID." }, 400);
    const response = await db("ej_call_triggers?id=eq." + encodeURIComponent(id) + "&owner_id=eq." + encodeURIComponent(user.id), { method: "DELETE", headers: { Prefer: "return=representation" } });
    const data = await response.json().catch(() => []);
    return response.ok ? json({ deleted: Array.isArray(data) && data.length > 0 }) : json({ error: "Could not delete this call trigger." }, 502);
  }
  return json({ error: "Unknown Agent Core action." }, 400);
});
