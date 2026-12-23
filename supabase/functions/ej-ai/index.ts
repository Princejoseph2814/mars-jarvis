// EJ Nexus shared AI gateway.
// Gemini remains the first provider. OpenRouter is a free-model fallback.
// Secrets are read only from Supabase Function Secrets; never returned to clients.

const ALLOWED_ORIGINS = new Set([
  "https://princejoseph2814.github.io",
  "https://mars-jarvis-7hbk.netlify.app",
]);

const corsHeaders = (origin: string | null) => ({
  // Public browser endpoint; no cookies are used. Echo the requesting origin to
  // prevent preflight failures on GitHub Pages, installed PWAs and preview hosts.
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
  "X-Content-Type-Options": "nosniff",
});

function jsonError(message: string, status: number, headers: HeadersInit) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { ...Object.fromEntries(new Headers(headers)), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function geminiMessages(payload: Record<string, unknown>) {
  const messages: Array<{role: string; content: string}> = [];
  const system = payload.systemInstruction as { parts?: Array<{text?: string}> } | undefined;
  const systemText = Array.isArray(system?.parts) ? system.parts.map(p => p?.text || "").join("\n") : "";
  const englishOnly = "MANDATORY LANGUAGE RULE: Respond in English only. All generated text and spoken-response text must be in clear, natural English. Never switch languages or produce non-English output, even if the user writes or speaks another language. Understand other languages when possible, but always answer in English.";
  messages.push({ role: "system", content: [systemText, englishOnly].filter(Boolean).join("\n\n") });
  const contents = payload.contents as Array<{role?: string; parts?: Array<{text?: string}>}> | undefined;
  for (const item of contents || []) {
    const content = Array.isArray(item.parts) ? item.parts.map(p => p?.text || "").filter(Boolean).join("\n") : "";
    if (!content) continue;
    messages.push({ role: item.role === "model" ? "assistant" : "user", content });
  }
  return messages;
}

function openRouterVisionMessages(payload: Record<string, unknown>) {
  const messages: Array<{role: string; content: unknown}> = [];
  const system = payload.systemInstruction as { parts?: Array<{text?: string}> } | undefined;
  const systemText = Array.isArray(system?.parts) ? system.parts.map(p => p?.text || "").join("\n") : "";
  const englishOnly = "MANDATORY LANGUAGE RULE: Respond in English only. All generated text and spoken-response text must be in clear, natural English. Never switch languages or produce non-English output, even if the user writes or speaks another language. Understand other languages when possible, but always answer in English.";
  messages.push({ role: "system", content: [systemText, englishOnly].filter(Boolean).join("\n\n") });
  const contents = payload.contents as Array<{role?: string; parts?: Array<Record<string, unknown>>}> | undefined;
  for (const item of contents || []) {
    const parts: Array<Record<string, unknown>> = [];
    for (const part of item.parts || []) {
      if (typeof part.text === "string" && part.text) {
        parts.push({ type: "text", text: part.text });
        continue;
      }
      const image = part.inlineData as {mimeType?: string; data?: string} | undefined;
      if (image) {
        const mime = String(image.mimeType || "image/jpeg").toLowerCase();
        const data = typeof image.data === "string" ? image.data : "";
        if (!/^image\/(jpeg|png|webp|gif)$/.test(mime) || !data) {
          throw new Error("The image format could not be prepared for the free vision backup.");
        }
        parts.push({ type: "image_url", image_url: { url: "data:" + mime + ";base64," + data } });
      } else if (part.fileData) {
        throw new Error("This image attachment format is not supported by the free vision backup yet.");
      }
    }
    if (parts.length) {
      messages.push({
        role: item.role === "model" ? "assistant" : "user",
        content: parts.some(part => part.type === "image_url") ? parts : parts.map(part => part.text).join("\n"),
      });
    }
  }
  return messages;
}

function geminiJson(openrouter: any) {
  const choice = openrouter?.choices?.[0];
  const content = choice?.message?.content;
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p: any) => p?.text || "").join("") : "";
  return {
    candidates: [{
      content: { role: "model", parts: [{ text }] },
      finishReason: choice?.finish_reason === "length" ? "MAX_TOKENS" : "STOP",
      index: 0,
    }],
    usageMetadata: {
      promptTokenCount: openrouter?.usage?.prompt_tokens || 0,
      candidatesTokenCount: openrouter?.usage?.completion_tokens || 0,
      totalTokenCount: openrouter?.usage?.total_tokens || 0,
    },
  };
}

function geminiStream(upstream: Response, cors: HeadersInit, provider = "OpenRouter") {
  const reader = upstream.body!.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) {
            if (buffer.trim()) processLine(buffer, controller, encoder);
            controller.close();
            return;
          }
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";
          for (const line of lines) processLine(line, controller, encoder);
          if (lines.length) return;
        }
      } catch {
        controller.error(new Error("OpenRouter stream interrupted"));
      }
    },
    async cancel() { await reader.cancel(); },
  });
  function processLine(line: string, controller: ReadableStreamDefaultController<Uint8Array>, encoder: TextEncoder) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const raw = trimmed.slice(5).trim();
    if (!raw || raw === "[DONE]") return;
    try {
      const packet = JSON.parse(raw);
      const choice = packet?.choices?.[0];
      const delta = choice?.delta?.content;
      const text = typeof delta === "string" ? delta : Array.isArray(delta) ? delta.map((p: any) => p?.text || "").join("") : "";
      if (!text && !choice?.finish_reason) return;
      const geminiPacket: any = { candidates: [{ index: 0, content: { role: "model", parts: text ? [{ text }] : [] } }] };
      if (choice?.finish_reason) geminiPacket.candidates[0].finishReason = choice.finish_reason === "length" ? "MAX_TOKENS" : "STOP";
      if (packet?.usage) geminiPacket.usageMetadata = {
        promptTokenCount: packet.usage.prompt_tokens || 0,
        candidatesTokenCount: packet.usage.completion_tokens || 0,
        totalTokenCount: packet.usage.total_tokens || 0,
      };
      controller.enqueue(encoder.encode("data: " + JSON.stringify(geminiPacket) + "\n\n"));
    } catch { /* Ignore provider metadata frames that are not JSON. */ }
  }
  const headers = new Headers(cors);
  headers.set("Content-Type", "text/event-stream; charset=utf-8");
  headers.set("Cache-Control", "no-cache, no-store");
  headers.set("X-Accel-Buffering", "no");
  headers.set("X-EJ-AI-Provider", provider);
  return new Response(body, { status: 200, headers });
}

async function callOpenRouter(payload: Record<string, unknown>, action: string, cors: HeadersInit) {
  const key = Deno.env.get("OPENROUTER_API_KEY");
  if (!key) return jsonError("The free AI backup is not configured yet. The owner must add OPENROUTER_API_KEY to Supabase Function Secrets.", 503, cors);
  if (action === "audio") return jsonError("Audio generation is not supported by the free text backup. Gemini audio remains the audio provider.", 503, cors);
  const contents = payload.contents as Array<{parts?: Array<Record<string, unknown>>}> | undefined;
  const hasImageInput = (contents || []).some(item => (item.parts || []).some(part => Boolean(part.inlineData || part.fileData)));
  let messages: Array<{role: string; content: unknown}>;
  try {
    messages = hasImageInput ? openRouterVisionMessages(payload) : geminiMessages(payload);
  } catch (error) {
    return jsonError(String(error instanceof Error ? error.message : error), 400, cors);
  }
  if (!messages.length) return jsonError("A valid text or image conversation is required for the free AI backup.", 400, cors);
  const generation = (payload.generationConfig || {}) as Record<string, unknown>;
  // Keep text requests on the existing free-only model rotation. Images use the dedicated free vision model.
  // No paid model is ever selected by this route.
  // Let OpenRouter choose from its currently healthy free models. Its free router
  // automatically filters for image support when the request contains image input.
  const body: Record<string, unknown> = {
    model: "openrouter/free",
    messages,
    stream: false,
    max_tokens: typeof generation.maxOutputTokens === "number" ? generation.maxOutputTokens : 1200,
  };
  if (typeof generation.temperature === "number") body.temperature = generation.temperature;
  if (typeof generation.maxOutputTokens === "number") body.max_tokens = generation.maxOutputTokens;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  if (!serviceKey || !supabaseUrl) return jsonError("The free AI usage guard is not configured.", 503, cors);
  try {
    const quota = await fetch(supabaseUrl + "/rest/v1/rpc/ej_consume_openrouter_quota", {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(3000),
    });
    if (!quota.ok) {
      console.error("OpenRouter quota guard failed", quota.status, (await quota.text()).slice(0, 500));
      return jsonError("The free AI usage guard is temporarily unavailable. Please try again shortly.", 503, cors);
    }
    const allowed = await quota.json();
    if (allowed !== true) return jsonError("EJ Nexus has reached its shared free AI allowance for now. Please try again after the daily limit resets.", 429, cors);
  } catch (error) {
    console.error("OpenRouter quota guard unavailable", String(error).slice(0, 300));
    return jsonError("The free AI usage guard is temporarily unavailable. Please try again shortly.", 503, cors);
  }
  let upstream: Response | null = null;
  let networkFailure = "";
  // Retry transient upstream/provider failures. The model list above is free-only;
  // OpenRouter can try the next listed multimodal model before this short retry cycle.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + key,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://princejoseph2814.github.io/mars-jarvis/",
          "X-Title": "EJ Nexus",
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      });
      networkFailure = "";
      if (upstream.ok || ![429, 502, 503, 504].includes(upstream.status) || attempt === 1) break;
      const retryAfter = Number(upstream.headers.get("Retry-After") || 0);
      const waitMs = Math.min(2000, Math.max(retryAfter > 0 ? retryAfter * 1000 : 0, 350 * (attempt + 1)));
      console.warn("OpenRouter transient upstream response; retrying", upstream.status, "attempt", attempt + 1);
      await upstream.text(); // Release the response body before retrying.
      await new Promise(resolve => setTimeout(resolve, waitMs));
    } catch (error) {
      networkFailure = String(error).slice(0, 300);
      console.warn("OpenRouter fallback request failed; retrying", networkFailure, "attempt", attempt + 1);
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 550 * (attempt + 1)));
    }
  }
  if (!upstream) {
    console.error("OpenRouter fallback unavailable after retries", networkFailure);
    return jsonError("The free AI backup could not be reached after several attempts. Please try again shortly.", 502, cors);
  }
  if (!upstream.ok) {
    const detail = await upstream.text();
    console.error("OpenRouter fallback failed", upstream.status, detail.slice(0, 1200));
    let errorData: any = {};
    try { errorData = JSON.parse(detail); } catch { /* provider returned non-JSON error */ }
    const limitSource = String(errorData?.error?.metadata?.limit_source || errorData?.error?.metadata?.limit || "").toLowerCase();
    const message = upstream.status === 429
      ? (limitSource.includes("upstream")
        ? "All currently available free backup models are busy. Please try again shortly."
        : "The shared free AI allowance is temporarily exhausted. Please try again after it resets.")
      : "The free AI backup is temporarily unavailable. Please try again later.";
    return new Response(JSON.stringify({ error: { message } }), {
      status: upstream.status === 429 ? 429 : 502,
      headers: { ...Object.fromEntries(new Headers(cors)), "Content-Type": "application/json", "Cache-Control": "no-store", "X-EJ-AI-Provider": "OpenRouter" },
    });
  }
  // Avoid hanging SSE responses from free routed models. Fetch one bounded
  // completion, then adapt it to the Gemini SSE format expected by EJ Nexus.
  const result = await upstream.json();
  const normalized = geminiJson(result);
  if (action === "stream") {
    const headers = new Headers(cors);
    headers.set("Content-Type", "text/event-stream; charset=utf-8");
    headers.set("Cache-Control", "no-cache, no-store");
    headers.set("X-EJ-AI-Provider", "OpenRouter");
    return new Response("data: " + JSON.stringify(normalized) + "\n\ndata: [DONE]\n\n", {
      status: 200,
      headers,
    });
  }
  return new Response(JSON.stringify(normalized), {
    status: 200,
    headers: { ...Object.fromEntries(new Headers(cors)), "Content-Type": "application/json", "Cache-Control": "no-store", "X-EJ-AI-Provider": "OpenRouter" },
  });
}


async function callApinex(payload: Record<string, unknown>, action: string, cors: HeadersInit) {
  const key = Deno.env.get("APINEX_API_KEY");
  if (!key) return jsonError("APInex backup is not configured yet. The owner must add APINEX_API_KEY to Supabase Function Secrets.", 503, cors);
  if (action === "audio") return jsonError("APInex text/vision fallback does not handle Gemini audio generation.", 503, cors);
  const contents = payload.contents as Array<{parts?: Array<Record<string, unknown>>}> | undefined;
  const hasImageInput = (contents || []).some(item => (item.parts || []).some(part => Boolean(part.inlineData || part.fileData)));
  let messages: Array<{role: string; content: unknown}>;
  try {
    messages = hasImageInput ? openRouterVisionMessages(payload) : geminiMessages(payload);
  } catch (error) {
    return jsonError(String(error instanceof Error ? error.message : error), 400, cors);
  }
  if (!messages.length) return jsonError("A valid text or image conversation is required for the APInex backup.", 400, cors);
  const generation = (payload.generationConfig || {}) as Record<string, unknown>;
  const body: Record<string, unknown> = {
    model: "free/deepseek-v4.1-flash",
    messages,
    stream: action === "stream",
    max_tokens: typeof generation.maxOutputTokens === "number" ? generation.maxOutputTokens : 1200,
  };
  if (typeof generation.temperature === "number") body.temperature = generation.temperature;
  try {
    const upstream = await fetch("https://api.apinex.bond/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) {
      const detail = await upstream.text();
      console.error("APInex fallback failed", upstream.status, detail.slice(0, 1000));
      const message = upstream.status === 429
        ? "APInex free-model capacity is temporarily busy. Please try again shortly."
        : upstream.status === 401 || upstream.status === 403
          ? "APInex authentication or account access needs attention."
          : "The APInex backup is temporarily unavailable. Please try again later.";
      return jsonError(message, upstream.status === 429 ? 429 : 502, cors);
    }
    if (action === "stream") return geminiStream(upstream, cors, "APInex");
    const result = await upstream.json();
    return new Response(JSON.stringify(geminiJson(result)), {
      status: 200,
      headers: { ...Object.fromEntries(new Headers(cors)), "Content-Type": "application/json", "Cache-Control": "no-store", "X-EJ-AI-Provider": "APInex" },
    });
  } catch (error) {
    console.error("APInex fallback request failed", String(error).slice(0, 400));
    return jsonError("Could not reach the APInex backup. Please try again shortly.", 502, cors);
  }
}

async function callBackupProviders(payload: Record<string, unknown>, action: string, cors: HeadersInit) {
  let openRouterResponse: Response | null = null;
  if (Deno.env.get("OPENROUTER_API_KEY")) {
    openRouterResponse = await callOpenRouter(payload, action, cors);
    if (openRouterResponse.ok) return openRouterResponse;
    console.warn("OpenRouter unavailable; trying APInex backup", openRouterResponse.status);
  }
  // The configured APInex model was confirmed to return HTTP 402 (subscription required).
  // Skip this known billing failure and return the OpenRouter result promptly.
  return openRouterResponse || jsonError("No free backup AI provider is configured. Please try again shortly.", 503, cors);
}

function splitEistInput(input: string): string[] {
  const sentences = input.match(/[^.!?]+[.!?]+["'”’)]*|[^.!?]+$/g) || [input];
  const chunks: string[] = []; let current = ""; let count = 0;
  const push = () => { if (current.trim()) chunks.push(current.trim()); current = ""; count = 0; };
  for (const sentence0 of sentences) {
    let sentence = sentence0.trim(); if (!sentence) continue;
    while (sentence.length > 4096) {
      let cut = sentence.lastIndexOf(" ", 4096); if (cut < 1) cut = 4096;
      const part = sentence.slice(0, cut);
      if (current) push(); chunks.push(part); sentence = sentence.slice(cut).trim();
    }
    const n = Math.max(1, (sentence.match(/[.!?]+["'”’)]*(?=\s|$)/g) || []).length);
    if (current && (current.length + sentence.length + 1 > 4096 || count + n > 240)) push();
    current += (current ? " " : "") + sentence; count += n;
  }
  push(); return chunks;
}
function eistDetails(body: string) {
  try { const e = JSON.parse(body)?.error || {}; return { code:String(e.code||""), message:String(e.message||"Éist request failed"), reset:Number(e.resets_at_ms||e.metadata?.resets_at_ms||0), fit:Number(e.fit_s||e.metadata?.fit_s||0) }; }
  catch { return { code:"", message:body.slice(0,250)||"Éist request failed", reset:0, fit:0 }; }
}
function eistRetryMs(v: string | null) {
  if (!v) return 0; const n=Number(v); if (Number.isFinite(n)&&n>=0) return n*1000;
  const d=Date.parse(v); return Number.isFinite(d)?Math.max(0,d-Date.now()):0;
}
async function callEist(payload: Record<string, unknown>, cors: HeadersInit) {
  const key=Deno.env.get("EIST_API_KEY");
  if (!key) return jsonError("Éist is not configured yet. Add EIST_API_KEY to Supabase Edge Function Secrets.",503,cors);
  const contents=payload.contents as Array<{parts?:Array<{text?:string}>}>|undefined;
  const input=(contents||[]).flatMap(x=>Array.isArray(x.parts)?x.parts.map(p=>p?.text||""):[]).filter(Boolean).join("\n").trim();
  if (!input) return jsonError("Text is required for voice generation.",400,cors);
  const voice=typeof payload.voice==="string"&&/^[a-z][a-z0-9_-]{1,79}$/i.test(payload.voice)?payload.voice:"af_heart";
  const pieces=splitEistInput(input), done:Uint8Array[]=[], failures:string[]=[];
  let daily:{reset:number;fit:number}|null=null;
  for(let i=0;i<pieces.length;i++){
    let bytes:Uint8Array|null=null, problem="Éist request failed";
    for(let attempt=0;attempt<2&&!bytes;attempt++){
      let res:Response;
      try {
        res=await fetch("https://speech.eist.app/v1/audio/speech",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({model:"eist-1",voice,input:pieces[i],response_format:"mp3",speed:1}),signal:AbortSignal.timeout(8500)});
      } catch(e) { problem="Éist connection failed: "+String(e).slice(0,150); break; }
      if(res.ok){
        try { const buf=new Uint8Array(await res.arrayBuffer()); const ct=(res.headers.get("content-type")||"").toLowerCase();
          if(!buf.length||ct.includes("json")||ct.startsWith("text/")) problem=eistDetails(new TextDecoder().decode(buf)).message;
          else bytes=buf;
        } catch(e) { problem="Éist audio stream ended before this piece completed: "+String(e).slice(0,120); }
      } else {
        const detail=eistDetails(await res.text()); problem=detail.message+" ("+(detail.code||res.status)+")";
        if(detail.code==="daily_limit_reached"){daily={reset:detail.reset,fit:detail.fit};break;}
        if(res.status===503){
          const wait=eistRetryMs(res.headers.get("Retry-After"));
          if(attempt<1) await new Promise(resolve=>setTimeout(resolve,Math.min(wait||700,1200)));
        } else break; // Quota/rate-limit responses immediately fall through to the next voice provider.
      }
    }
    if(bytes) done.push(bytes);
    else { failures.push("Piece "+(i+1)+": "+problem); if(daily) break; }
  }
  if(!done.length){
    const extra=daily?" Daily allowance resets at "+(daily.reset?new Date(daily.reset).toISOString():"the next reset")+"; "+daily.fit+" seconds still fit.":"";
    return jsonError((failures[0]||"Éist returned no audio.")+extra,daily?429:502,cors);
  }
  const size=done.reduce((n,x)=>n+x.length,0), audio=new Uint8Array(size); let offset=0;
  for(const part of done){audio.set(part,offset);offset+=part.length;}
  const h=new Headers(cors); h.set("Content-Type","audio/mpeg");h.set("Cache-Control","no-store");h.set("X-Content-Type-Options","nosniff");h.set("X-EJ-AI-Provider","Eist");h.set("X-EJ-Eist-Completed-Pieces",String(done.length));h.set("X-EJ-Eist-Total-Pieces",String(pieces.length));
  if(failures.length)h.set("X-EJ-Eist-Partial",failures.join(" | ").slice(0,900));
  if(daily){h.set("X-EJ-Eist-Reset-At",String(daily.reset||""));h.set("X-EJ-Eist-Fit-Seconds",String(daily.fit));}
  return new Response(audio,{status:200,headers:h});
}
async function eistGet(path:"voices"|"usage"|"status",cors:HeadersInit){
  const key=Deno.env.get("EIST_API_KEY");if(!key)return jsonError("Éist is not configured. Add EIST_API_KEY to Supabase Function Secrets.",503,cors);
  try{const r=await fetch("https://speech.eist.app/v1/"+path,{headers:{"Authorization":"Bearer "+key},signal:AbortSignal.timeout(15000)});const body=await r.text();if(!r.ok)return jsonError(eistDetails(body).message,r.status,cors);
    return new Response(body,{status:200,headers:{...Object.fromEntries(new Headers(cors)),"Content-Type":"application/json","Cache-Control":"no-store"}});
  }catch{return jsonError("Could not reach Éist "+path+" endpoint.",502,cors);}
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const cors = corsHeaders(origin);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const openrouterKey = Deno.env.get("OPENROUTER_API_KEY");
  if (req.method === "GET") {
    return new Response(JSON.stringify({
      ok: true,
      service: "ej-ai",
      providers: { gemini: Boolean(geminiKey), openrouterFree: Boolean(openrouterKey), apinexFree: Boolean(Deno.env.get("APINEX_API_KEY")), eistFreeVoice: Boolean(Deno.env.get("EIST_API_KEY")), grok: false },
      routing: "Gemini primary; OpenRouter dynamic free-model router",
      openrouterFallbackModel: "openrouter/free",
      openrouterVisionModel: "openrouter/free (vision-capable routing)",
      openrouterDailyLimit: 45,
      openrouterPerMinuteLimit: 18,
      grok: false,
    }), {
      status: 200,
      headers: { ...Object.fromEntries(new Headers(cors)), "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  }
  if (req.method !== "POST") return jsonError("Method not allowed.", 405, cors);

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
  if (!["stream", "generate", "audio", "eist-audio", "eist-voices", "eist-usage", "eist-status"].includes(action)) return jsonError("Unsupported AI action.", 400, cors);

  const model = typeof payload.model === "string" ? payload.model : (action === "audio" ? "gemini-3.1-flash-tts-preview" : "gemini-2.5-flash");
  if (!/^[a-zA-Z0-9._-]{1,100}$/.test(model)) return jsonError("Invalid model name.", 400, cors);

  if (action === "eist-audio") return await callEist(payload, cors);
  if (action === "eist-voices") return await eistGet("voices", cors);
  if (action === "eist-usage") return await eistGet("usage", cors);
  if (action === "eist-status") return await eistGet("status", cors);

  if (!geminiKey) return await callBackupProviders(payload, action, cors);

  const upstreamBody = { ...payload };
  if (action !== "audio") {
    const existingSystem = (upstreamBody.systemInstruction || {}) as Record<string, unknown>;
    const existingParts = Array.isArray(existingSystem.parts) ? existingSystem.parts : [];
    upstreamBody.systemInstruction = {
      ...existingSystem,
      parts: [...existingParts, { text: "MANDATORY LANGUAGE RULE: Respond in English only. All generated text and spoken responses must be clear, natural English. Never switch languages or produce non-English output, even if the user writes or speaks another language. Understand other languages when possible, but always answer in English." }],
    };
  }
  delete upstreamBody.action;
  delete upstreamBody.model;
  if (!Array.isArray(upstreamBody.contents) && action !== "audio") return jsonError("A valid contents array is required.", 400, cors);

  const method = action === "stream" ? "streamGenerateContent?alt=sse" : "generateContent";
  const endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":" + method;
  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": geminiKey },
      body: JSON.stringify(upstreamBody),
      // Bound provider wait time so a stalled Gemini request can reach the free backup.
      signal: AbortSignal.timeout(12000),
    });
    if ([403, 404, 429, 500, 502, 503, 504].includes(upstream.status) && (openrouterKey || Deno.env.get("APINEX_API_KEY")) && action !== "audio") {
      console.warn("Gemini unavailable; trying configured free backup providers", upstream.status);
      return await callBackupProviders(payload, action, cors);
    }
    const headers = new Headers(cors);
    headers.set("Content-Type", upstream.headers.get("content-type") || "application/json");
    headers.set("Cache-Control", "no-store");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("X-EJ-AI-Provider", "Gemini");
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    if ((openrouterKey || Deno.env.get("APINEX_API_KEY")) && action !== "audio") return await callBackupProviders(payload, action, cors);
    return jsonError("Unable to contact the AI provider. Please try again.", 502, cors);
  }
});
