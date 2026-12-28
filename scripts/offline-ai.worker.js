import { CreateMLCEngine } from "@mlc-ai/web-llm";
const MODEL_ID = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";
let engine = null;
let initPromise = null;
async function ensureEngine(id) {
  if (engine) return engine;
  if (initPromise) return initPromise;
  initPromise = CreateMLCEngine(id || MODEL_ID, {
    initProgressCallback: (report) => self.postMessage({
      type: "progress",
      progress: Number(report.progress || 0),
      text: String(report.text || "Preparing local model…")
    })
  }).then(value => {
    engine = value;
    return engine;
  }).finally(() => { initPromise = null; });
  return initPromise;
}
self.onmessage = async (event) => {
  const message = event.data || {};
  const id = message.id;
  try {
    if (message.type === "init") {
      await ensureEngine(message.modelId || MODEL_ID);
      self.postMessage({ type: "done", id, text: "ready" });
      return;
    }
    if (message.type === "chat") {
      const active = await ensureEngine(MODEL_ID);
      const stream = await active.chat.completions.create({
        messages: message.messages || [],
        temperature: 0.65,
        max_tokens: 512,
        stream: true
      });
      let text = "";
      for await (const chunk of stream) {
        const token = chunk.choices?.[0]?.delta?.content || "";
        if (token) {
          text += token;
          self.postMessage({ type: "token", id, text: token });
        }
      }
      self.postMessage({ type: "done", id, text });
      return;
    }
    throw new Error("Unsupported Offline AI worker command.");
  } catch (error) {
    self.postMessage({ type: "error", id, error: String(error?.message || error || "Local model error") });
  }
};
