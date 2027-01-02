/* EJ Nexus offline app-shell cache.
   Core workspace assets are cached before activation; optional assets fail independently.
   User records remain in localStorage / IndexedDB. Network-only AI and cloud features
   are intentionally not faked when offline. */
const CACHE_NAME = "ej-nexus-shell-v316";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./privacy.html",
  "./cyber-intel.js",
  "./ej-tools.js",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // The main workspace is the one required asset. If this fails, keep the
    // current worker active rather than installing a broken offline shell.
    await cache.add("./index.html");
    // On-device tools are part of the usable offline workspace, not optional
    // decoration. Require this module before activating the new app shell.
    await cache.add("./ej-tools.js");
    // Cache the root route and supporting assets opportunistically. A missing
    // optional icon/privacy page must not prevent offline startup.
    await Promise.all(APP_SHELL.filter(path => path !== "./index.html" && path !== "./ej-tools.js").map(async path => {
      try { await cache.add(path); } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("ej-nexus-shell-") && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
      .then(() => self.registration.getNotifications())
      .then(notifications => notifications
        .filter(notification => {
          const tag = notification.tag || "";
          const body = String(notification.body || "").normalize("NFKC").trim().toLowerCase().replace(/[.!?]+$/, "");
          return tag.startsWith("ej-reminder-") || tag.startsWith("ej-local-") || body === "continue my work";
        })
        .forEach(notification => notification.close()))
  );
});

self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) {}
  const incomingCall = payload.type === "incoming_call";
  const title = incomingCall ? "Incoming call from Jarvis" : (payload.title || "EJ Nexus · Jarvis");
  const options = {
    body: incomingCall ? "Jarvis is calling. Open EJ Nexus to answer." : (payload.body || "You have an important reminder."),
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.tag || (incomingCall ? "ej-incoming-call" : "ej-nexus-push"),
    silent: false,
    timestamp: Date.now(),
    dir: "ltr",
    lang: "en-US",
    renotify: incomingCall,
    requireInteraction: incomingCall,
    vibrate: incomingCall ? [500, 250, 500, 250, 800] : [180, 90, 180],
    actions: incomingCall ? [{ action: "open_call", title: "Open call" }, { action: "decline", title: "Decline" }] : [],
    data: { type: payload.type || "notification", url: payload.url || "./?voice=1", reminderText: payload.reminderText || payload.body || "", callId: payload.callId || null }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  const data = event.notification.data || {};
  const reminderText = data.reminderText || "";
  const isCall = data.type === "incoming_call";
  const action = event.action || "open";
  event.notification.close();
  const targetUrl = new URL("./?voice=1", self.registration.scope);
  if (isCall && data.callId) targetUrl.searchParams.set("incomingCall", String(data.callId));
  const target = targetUrl.href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (isCall && action === "decline") {
      for (const client of windows) {
        try { client.postMessage({ type: "EJ_CALL_DECLINED", callId: data.callId || null }); } catch (_) {}
      }
      return;
    }
    const message = isCall
      ? { type: action === "answer" ? "EJ_INCOMING_CALL_ANSWER" : "EJ_INCOMING_CALL", callId: data.callId || null, source: "notification" }
      : { type: "EJ_OPEN_VOICE", reminderText };
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        try { client.postMessage(message); } catch (_) {}
        return;
      }
    }
    if (self.clients.openWindow) {
      const opened = await self.clients.openWindow(target);
      if (opened) {
        await new Promise(resolve => setTimeout(resolve, 900));
        try { opened.postMessage(message); } catch (_) {}
      }
    }
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  const localRequest = url.origin === self.location.origin;
  // WebLLM's pinned ESM bundle and its matching WASM runtime must be available
  // on later offline launches. Model weights use WebLLM's own model cache.
  const offlineAiModule = ["esm.run","esm.sh"].includes(url.hostname);
  const offlineAiRuntime = url.hostname === "raw.githubusercontent.com" &&
    url.pathname.startsWith("/mlc-ai/binary-mlc-llm-libs/");
  if (!localRequest && !offlineAiModule && !offlineAiRuntime) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (offlineAiModule || offlineAiRuntime) {
      // Once prepared, serve the pinned engine/runtime from local cache first.
      // This avoids waiting on a failed network request during a true offline
      // launch. A missing resource is fetched and cached on the first online run.
      const cachedModule = await cache.match(request);
      if (cachedModule) return cachedModule;
      try {
        const response = await fetch(request);
        if (response && response.ok && (response.type === "cors" || response.type === "basic")) {
          await cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch (_) {
        return new Response("Offline AI engine module is not cached yet. Connect once, open Downloadables, and finish preparing a local model.", {
          status: 503, headers: {"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}
        });
      }
    }
    const isNavigation = request.mode === "navigate";
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic" && !request.headers.has("authorization")) {
        await cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (_) {
      const cached = await caches.match(request, { ignoreSearch: isNavigation });
      if (cached) return cached;
      if (isNavigation) {
        const shell = await cache.match("./index.html");
        if (shell) return shell;
      }
      return new Response("EJ Nexus is offline. Reconnect to access this feature.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
      });
    }
  })());
});
