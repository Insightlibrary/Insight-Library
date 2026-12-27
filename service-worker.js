/*
 * Insight Library service worker.
 * Cache only the public app shell and static assets. Never cache API responses,
 * account pages, authentication, payment callbacks, purchases or private files.
 */
const CACHE_VERSION = "insight-library-shell-v2";
const SHELL_FILES = ["/offline.html", "/manifest.webmanifest", "/insight-library-icon.svg", "/insight-library-logo.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL_FILES)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("insight-library-") && key !== CACHE_VERSION).map((key) => caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // Never intercept API calls or sensitive routes.
  if (url.pathname.startsWith("/api/") || /\/(account|purchases|admin|login|register|payment-success|reset-password|forgot-password)(\.html)?$/i.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match("/offline.html")) || Response.error()));
    return;
  }

  // JavaScript and CSS are network-first so a deployment can update the app promptly.
  if (/\.(css|js)$/i.test(url.pathname)) {
    event.respondWith(fetch(request).then((response) => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(async () => (await caches.match(request)) || Response.error()));
    return;
  }

  // Images, icons and fonts are cache-first because they are static presentation assets.
  if (/\.(svg|png|jpg|jpeg|webp|woff2?)$/i.test(url.pathname)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
      }
      return response;
    })));
  }
});

// Display notifications delivered by the backend push service.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() || "A new publication is available." }; }
  const title = data.title || "New on Insight Library";
  const options = {
    body: data.body || "A new article or post has been published.",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: data.url || "/articles/" },
    tag: data.tag || "insight-library-publication",
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/articles/", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
    const existing = clients.find((client) => client.url.startsWith(self.location.origin));
    if (existing) { existing.navigate(target); return existing.focus(); }
    return self.clients.openWindow(target);
  }));
});
