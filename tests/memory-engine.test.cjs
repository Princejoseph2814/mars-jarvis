const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("index.html", "utf8");
const rankStart = source.indexOf("function ejRankAgentMemoriesForQuery");
const rankEnd = source.indexOf("async function ejAIRequest", rankStart);
const memoryStart = source.indexOf("function ejReadLocalAgentMemories");
const memoryEnd = source.indexOf("\nfunction log(", memoryStart);
if ([rankStart, rankEnd, memoryStart, memoryEnd].some(value => value < 0)) {
  throw new Error("Could not extract EJ Nexus memory engine for tests.");
}
const storage = new Map();
const localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: key => storage.delete(key)
};
let online = false;
let cloudSaves = 0;
const window = { ejAgentMemoryCache: [], addEventListener() {}, ejAgentMemorySyncPromise: null };
const context = {
  window,
  navigator: { get onLine() { return online; } },
  localStorage,
  status() {},
  $(selector) { return null; },
  setTimeout() {},
  ejAgentRequest: async (_action, payload) => {
    cloudSaves++;
    return { memory: { ...payload, id: "cloud-" + cloudSaves, updated_at: new Date().toISOString() } };
  },
  Date,
  Math,
  JSON,
  Set,
  String,
  Number,
  Array
};
vm.createContext(context);
vm.runInContext(source.slice(rankStart, rankEnd) + "\n" + source.slice(memoryStart, memoryEnd), context);

(async () => {
  const durable = "I prefer EJ Nexus to preserve durable project decisions across chats.";
  context.ejCaptureExplicitMemory(durable);
  let local = JSON.parse(storage.get("ej_nexus_local_memories") || "[]");
  let pending = JSON.parse(storage.get("ej_pending_agent_memories") || "[]");
  if (local.length !== 1 || pending.length !== 1 || cloudSaves !== 0) {
    throw new Error("Offline durable memory was not saved locally and queued for sync.");
  }
  const ranked = context.ejRankAgentMemoriesForQuery("EJ Nexus project decisions", local, 1);
  if (!ranked.length || !ranked[0].content.includes("project decisions")) {
    throw new Error("Relevant local memory was not retrieved for the query.");
  }
  context.ejCaptureExplicitMemory("I prefer EJ Nexus to remember my medical diagnosis.");
  local = JSON.parse(storage.get("ej_nexus_local_memories") || "[]");
  if (local.length !== 1) throw new Error("Sensitive medical content was incorrectly saved.");
  online = true;
  await context.ejSyncPendingAgentMemories();
  pending = JSON.parse(storage.get("ej_pending_agent_memories") || "[]");
  local = JSON.parse(storage.get("ej_nexus_local_memories") || "[]");
  if (pending.length !== 0 || cloudSaves !== 1 || !window.ejAgentMemoryCache.length || local.length !== 0) {
    throw new Error("Pending local memory did not sync, clear and move to cloud memory after reconnection.");
  }
  context.ejCaptureExplicitMemory(durable);
  pending = JSON.parse(storage.get("ej_pending_agent_memories") || "[]");
  local = JSON.parse(storage.get("ej_nexus_local_memories") || "[]");
  if (pending.length !== 0 || local.length !== 0) {
    throw new Error("Duplicate memory capture was not deduplicated.");
  }
  process.stdout.write("PASS offline local memory, relevant retrieval, sensitive-data exclusion, reconnect sync and deduplication.\n");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
