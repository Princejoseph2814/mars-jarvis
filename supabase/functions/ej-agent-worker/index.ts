// Scheduled EJ Nexus Agent Core worker. Invoke from Supabase Cron once per minute.
const cors = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: cors });

Deno.serve(async (req: Request) => {
  const secret = Deno.env.get("EJ_AGENT_WORKER_SECRET");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const url = Deno.env.get("SUPABASE_URL");
  const gemini = Deno.env.get("GEMINI_API_KEY");
  if (!secret || !service || !url || !gemini) return reply({ error: "Agent worker is not configured." }, 503);
  if (req.headers.get("authorization") !== "Bearer " + secret) return reply({ error: "Unauthorized." }, 401);
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);

  const claim = await fetch(url + "/rest/v1/rpc/claim_ej_agent_jobs", {
    method: "POST",
    headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json" },
    body: JSON.stringify({ batch_size: 5 }),
  });
  if (!claim.ok) return reply({ error: "Could not claim due agent tasks." }, 502);
  const jobs = await claim.json();
  let completed = 0, failed = 0;

  for (const job of jobs) {
    try {
      const prompt = [
        "You are EJ Nexus Agent, a careful personal assistant.",
        "Complete the user's requested background task and return a useful, concise result.",
        "Do not claim to have sent messages, made calls, changed external accounts, or performed actions you cannot perform.",
        "If the request requires an unavailable external integration, explain exactly what is missing.",
        "Task type: " + job.job_type,
        "Task title: " + job.title,
        "User instructions: " + job.instructions,
      ].join("\n\n");
      const ai = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": gemini },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { temperature: 0.4, maxOutputTokens: 1800 } }),
      });
      const payload = await ai.json();
      if (!ai.ok) throw new Error(payload?.error?.message || ("AI provider returned " + ai.status));
      const result = (payload?.candidates?.[0]?.content?.parts || []).map((p: {text?:string}) => p.text || "").join("").trim();
      if (!result) throw new Error("The AI provider returned an empty result.");
      const saved = await fetch(url + "/rest/v1/ej_agent_jobs?id=eq." + encodeURIComponent(job.id), {
        method: "PATCH",
        headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ status: "completed", result, completed_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
      });
      if (!saved.ok) throw new Error("Could not save the completed task.");
      completed++;
    } catch (error) {
      await fetch(url + "/rest/v1/ej_agent_jobs?id=eq." + encodeURIComponent(job.id), {
        method: "PATCH",
        headers: { apikey: service, Authorization: "Bearer " + service, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ status: "failed", last_error: String(error).slice(0, 500), updated_at: new Date().toISOString() }),
      });
      failed++;
    }
  }
  return reply({ ok: true, claimed: jobs.length, completed, failed });
});
