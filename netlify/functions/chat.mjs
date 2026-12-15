// EJ Nexus private Gemini proxy for Netlify Functions.
const ALLOWED_ORIGINS = new Set([
  "https://princejoseph2814.github.io",
  "https://mars-jarvis-7hbk.netlify.app"
]);
function cors(origin) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "https://princejoseph2814.github.io",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff"
  };
}
export default async (request) => {
  const headers = cors(request.headers.get("origin") || "");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return new Response(JSON.stringify({ error: { message: "Method not allowed." } }), { status: 405, headers: { ...headers, "Content-Type": "application/json" } });
  let apiKey = "";
  try { if (typeof Netlify !== "undefined" && Netlify.env?.get) apiKey = Netlify.env.get("GEMINI_API_KEY") || ""; } catch (_) {}
  if (!apiKey && typeof process !== "undefined") apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey) return new Response(JSON.stringify({ error: { message: "The EJ Nexus server is missing its GEMINI_API_KEY environment variable. Configure it for Functions and redeploy." } }), { status: 503, headers: { ...headers, "Content-Type": "application/json" } });
  let payload;
  try {
    const raw = await request.text();
    if (raw.length > 5000000) return new Response(JSON.stringify({ error: { message: "Request is too large." } }), { status: 413, headers: { ...headers, "Content-Type": "application/json" } });
    payload = JSON.parse(raw);
  } catch (_) { return new Response(JSON.stringify({ error: { message: "Invalid JSON request." } }), { status: 400, headers: { ...headers, "Content-Type": "application/json" } }); }
  const model = String(payload?.model || "gemini-3.5-flash-lite");
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model) || !Array.isArray(payload?.contents)) return new Response(JSON.stringify({ error: { message: "Invalid model or conversation payload." } }), { status: 400, headers: { ...headers, "Content-Type": "application/json" } });
  try {
    const upstream = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":streamGenerateContent?alt=sse", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey }, body: JSON.stringify(payload)
    });
    const out = new Headers(headers);
    out.set("Content-Type", upstream.headers.get("content-type") || "application/json");
    out.set("Cache-Control", "no-store");
    return new Response(upstream.body, { status: upstream.status, headers: out });
  } catch (_) { return new Response(JSON.stringify({ error: { message: "Unable to contact the AI provider. Please try again." } }), { status: 502, headers: { ...headers, "Content-Type": "application/json" } }); }
};
