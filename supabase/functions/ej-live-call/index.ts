import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY")!;
const ALLOWED_ORIGIN = "https://princejoseph2814.github.io";

Deno.serve(async (req: Request) => {
  if ((req.headers.get("origin") || "") !== ALLOWED_ORIGIN) return new Response("Forbidden", { status: 403 });
  if ((req.headers.get("upgrade") || "").toLowerCase() !== "websocket") return Response.json({ error: "WebSocket connection required." }, { status: 426 });
  if (!GEMINI_API_KEY) return Response.json({ error: "Live voice is not configured on the EJ Nexus server." }, { status: 503 });
  const offered = (req.headers.get("sec-websocket-protocol") || "").split(",").map(x => x.trim());
  const authProtocol = offered.find(x => x.startsWith("jwt."));
  const token = authProtocol?.slice(4);
  if (!token || !offered.includes("ej-nexus-live")) return Response.json({ error: "Sign in to your EJ Nexus device profile before calling Jarvis." }, { status: 401 });
  const auth = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) return Response.json({ error: "Your EJ Nexus session expired. Refresh and try again." }, { status: 401 });

  const { socket, response } = Deno.upgradeWebSocket(req, { protocol: "ej-nexus-live" });
  const upstreamUrl = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=" + encodeURIComponent(GEMINI_API_KEY);
  const upstream = new WebSocket(upstreamUrl);
  let upstreamReady = false;
  let upstreamOpenedAt = 0;
  let setupSeen = false;
  let setupComplete = false;
  const queue: Array<string | ArrayBuffer | Blob> = [];
  const closed = new Promise<void>(resolve => socket.addEventListener("close", () => resolve()));
  const runtime = (globalThis as any).EdgeRuntime;
  runtime?.waitUntil?.(closed);

  socket.onmessage = event => {
    let outgoing = event.data;
    if (typeof outgoing === "string") {
      try {
        const setupPacket = JSON.parse(outgoing);
        if (setupPacket?.setup) {
          const parts = Array.isArray(setupPacket.setup.systemInstruction?.parts) ? setupPacket.setup.systemInstruction.parts : [];
          const prior = parts.map((part: any) => String(part?.text || "")).filter(Boolean).join("\n");
          setupPacket.setup.systemInstruction = { parts: [{ text: prior + "\n\nMANDATORY LANGUAGE RULE: Speak English only at all times, regardless of the language the user speaks. Never switch languages or produce non-English spoken output. Understand other languages when possible, but always respond in clear natural English." }] };
          outgoing = JSON.stringify(setupPacket);
        }
      } catch { /* Forward non-JSON frames unchanged. */ }
    }
    if (typeof event.data === "string") {
      try {
        const packet = JSON.parse(event.data);
        if (packet?.setup) {
          setupSeen = true;
          console.log("ej-live-call: browser setup received", JSON.stringify({ model: packet.setup.model, responseModalities: packet.setup.generationConfig?.responseModalities || [] }));
        }
      } catch { /* Forward the original frame unchanged. */ }
    }
    if (upstream.readyState === WebSocket.OPEN) {
      try { upstream.send(outgoing); if (setupSeen) console.info("ej-live-call: browser setup forwarded upstream"); }
      catch (error) { console.error("ej-live-call: failed forwarding browser frame", String(error).slice(0, 400)); }
    } else if (upstream.readyState === WebSocket.CONNECTING && queue.length < 80) queue.push(outgoing);
  };
  upstream.onopen = () => {
    console.log("ej-live-call: Gemini websocket opened; flushing queued setup", JSON.stringify({ queuedMessages: queue.length, setupSeen }));
    upstreamReady = true;
    upstreamOpenedAt = Date.now();
    for (const message of queue.splice(0)) { try { upstream.send(message); } catch (error) { console.error("ej-live-call: queued frame forwarding failed", String(error).slice(0, 400)); } }
  };
  upstream.onmessage = async event => {
    /*
     * Supabase's Deno WebSocket runtime can expose upstream text frames as Blob.
     * The browser client expects JSON strings; forwarding the Blob verbatim made
     * JSON.parse fail and hid setupComplete, so the call timed out despite frames arriving.
     */
    let forwarded: string | ArrayBuffer | Blob = event.data;
    let textFrame: string | null = null;
    try {
      if (typeof event.data === "string") textFrame = event.data;
      else if (event.data instanceof Blob) textFrame = await event.data.text();
      else if (event.data instanceof ArrayBuffer) {
        const decoded = new TextDecoder().decode(event.data);
        if (decoded.trimStart().startsWith("{")) textFrame = decoded;
      }
    } catch (error) {
      console.warn("ej-live-call: could not decode upstream frame", String(error).slice(0, 250));
    }
    if (textFrame !== null) {
      forwarded = textFrame;
      try {
        const packet = JSON.parse(textFrame);
        const frameMeta = { type: "json", keys: Object.keys(packet || {}), setupComplete: Boolean(packet?.setupComplete), hasError: Boolean(packet?.error), errorCode: packet?.error?.code || null };
        console.info("ej-live-call: Gemini server frame metadata", JSON.stringify(frameMeta));
        if (packet?.setupComplete) { setupComplete = true; console.log("ej-live-call: Gemini setupComplete received"); }
        if (packet?.error) console.error("ej-live-call: Gemini session error", JSON.stringify(packet.error).slice(0, 1000));
      } catch {
        console.info("ej-live-call: upstream non-JSON text frame", JSON.stringify({ length: textFrame.length }));
      }
    } else {
      console.info("ej-live-call: Gemini binary frame metadata", JSON.stringify({ type: typeof event.data, byteLength: event.data instanceof ArrayBuffer ? event.data.byteLength : event.data instanceof Blob ? event.data.size : null }));
    }
    if (socket.readyState === WebSocket.OPEN) socket.send(forwarded);
  };
  upstream.onerror = () => {
    console.error("ej-live-call: Gemini upstream websocket error");
    if (socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ ejError: "Gemini Live could not establish the voice session. The provider may be unavailable, the model may not be enabled, or the API key may have reached its quota." }));
      socket.close(1011, "Gemini Live upstream error");
    }
  };
  upstream.onclose = event => {
    console.warn("ej-live-call: Gemini upstream closed", JSON.stringify({ code: event.code, reason: event.reason || "", wasClean: event.wasClean, setupSeen, setupComplete, upstreamReady, elapsedMs: upstreamOpenedAt ? Date.now() - upstreamOpenedAt : null }));
    if (socket.readyState === WebSocket.OPEN) {
      try { socket.send(JSON.stringify({ ejError: event.reason || (setupComplete ? "Gemini Live disconnected the call." : setupSeen ? "Gemini closed the voice session before setup completed. Check Live API access for this key." : "The voice setup did not reach Gemini. Please retry.") })); } catch (_) {}
      socket.close(1011, "Live AI connection closed");
    }
  };
  socket.onclose = event => { console.info("ej-live-call: browser socket closed", JSON.stringify({ code: event.code, reason: event.reason || "", setupSeen, setupComplete })); try { upstream.close(1000, "Browser call ended"); } catch (_) {} };
  socket.onerror = () => { try { upstream.close(1011, "Browser socket error"); } catch (_) {} };
  const timeout = setTimeout(() => {
    if (!upstreamReady && socket.readyState === WebSocket.OPEN) {
      console.error("ej-live-call: Gemini websocket connection timed out");
      socket.send(JSON.stringify({ ejError: "Timed out connecting to Gemini Live. Please try again." }));
      socket.close(1011, "Upstream timeout");
      try { upstream.close(); } catch (_) {}
    }
  }, 15000);
  socket.addEventListener("close", () => clearTimeout(timeout), { once: true });
  return response;
});