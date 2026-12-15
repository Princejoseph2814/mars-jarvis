/* EJ Nexus offline app-shell cache.
   Bump the version whenever the app shell or cached assets change. */
const CACHE_NAME = "ej-nexus-shell-v20";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./privacy.html",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith("ej-nexus-shell-") && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});


self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) {}
  const title = payload.title || "EJ Nexus · Jarvis";
  const options = {
    body: payload.body || "You have an important reminder.",
    icon: "./icon-192.png",
    badge: "./icon-192.png",
    tag: payload.tag || "ej-nexus-push",
    renotify: true,
    requireInteraction: true,
    data: { url: payload.url || "./?voice=1", reminderText: payload.reminderText || payload.body || "" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  const reminderText = event.notification.data?.reminderText || "";
  event.notification.close();
  const target = new URL("./?voice=1", self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        try { client.postMessage({ type: "EJ_OPEN_VOICE", reminderText }); } catch (_) {}
        return;
      }
    }
    if (self.clients.openWindow) {
      const opened = await self.clients.openWindow(target);
      if (opened) {
        await new Promise(resolve => setTimeout(resolve, 700));
        try { opened.postMessage({ type: "EJ_OPEN_VOICE", reminderText }); } catch (_) {}
      }
    }
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
      }
      return response;
    }).catch(() =>
      caches.match(request).then(cached =>
        cached || (request.mode === "navigate" ? caches.match("./index.html") : undefined)
      )
    )
  );
});
