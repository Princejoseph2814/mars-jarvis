// EJ Nexus shared AI gateway for Supabase Edge Functions.
// The Gemini key stays in Supabase Function Secrets and is never sent to the browser.

const ALLOWED_ORIGINS = new Set([
  "https://princejoseph2814.github.io",
  "https://mars-jarvis-7hbk.netlify.app",
]);

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://princejoseph2814.github.io",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
});

function jsonError(message: string, status: number, headers: HeadersInit) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { ...Object.fromEntries(new Headers(headers)), "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const cors = corsHeaders(origin);

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  // Safe health check: confirms that this exact function is deployed without exposing secrets.
  if (req.method === "GET") {
    return new Response(JSON.stringify({ ok: true, service: "ej-ai", configured: Boolean(apiKey) }), {
      status: 200,
      headers: { ...Object.fromEntries(new Headers(cors)), "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  if (req.method !== "POST") return jsonError("Method not allowed.", 405, cors);
  if (!apiKey) {
    return jsonError("EJ Nexus AI is not configured yet. The owner must add GEMINI_API_KEY to Supabase Function Secrets.", 503, cors);
  }

  let payload: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 5_000_000) return jsonError("Request is too large.", 413, cors);
    payload = JSON.parse(raw);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Invalid object");
  } catch {
    return jsonError("Invalid JSON request.", 400, cors);
  }

  const action = typeof payload.action === "string" ? payload.action : "stream";
  if (!["stream", "generate", "audio"].includes(action)) {
    return jsonError("Unsupported AI action.", 400, cors);
  }

  const model = typeof payload.model === "string" ? payload.model : (
    action === "audio" ? "gemini-3.1-flash-tts-preview" : "gemini-3.5-flash-lite"
  );
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model)) {
    return jsonError("Invalid model name.", 400, cors);
  }

  const upstreamBody = { ...payload };
  delete upstreamBody.action;
  delete upstreamBody.model;

  if (!Array.isArray(upstreamBody.contents)) {
    return jsonError("A valid contents array is required.", 400, cors);
  }

  const method = action === "stream" ? "streamGenerateContent?alt=sse" : "generateContent";
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" +
    encodeURIComponent(model) + ":" + method;

  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(upstreamBody),
    });

    const headers = new Headers(cors);
    headers.set("Content-Type", upstream.headers.get("content-type") || "application/json");
    headers.set("Cache-Control", "no-store");
    headers.set("X-Content-Type-Options", "nosniff");

    // Pass the provider response through so the app can handle JSON, SSE, and provider errors.
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (_error) {
    return jsonError("Unable to contact the AI provider. Please try again.", 502, cors);
  }
});
