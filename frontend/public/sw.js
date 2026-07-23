// ── Bob's Cookies Service Worker ──────────────────────────────────────────────
// Handles: static asset caching, API caching, offline fallback, push notifications


// ── Push Notifications ─────────────────────────────────────────────────────────

self.addEventListener("push", event => {
  if (!event.data) return;

  let data = {};
  try { data = event.data.json(); } catch { data = { title: "Bob's Cookies", body: event.data.text() }; }

  const title   = data.title || "Bob's Cookies";
  const options = {
    body:    data.body  || "You have a new update!",
    icon:    data.icon  || "/icon-192.png",
    badge:   "/icon-192.png",
    vibrate: [200, 100, 200],
    data:    { url: data.url || "/orders/history" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Clicking a push notification opens the order history page
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/orders/history";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      // If app is already open, focus the existing tab
      for (const client of list) {
        if (client.url.includes(self.location.origin) && "focus" in client) {
          client.focus();
          client.navigate(targetUrl);
          return;
        }
      }
      // Otherwise open a new tab
      clients.openWindow(targetUrl);
    })
  );
});


// Strategy:
//   Static assets (JS, CSS, fonts, images) → Cache First
//   API calls (bobscookies.onrender.com and the local dev API) → Network only, never cached
//   Navigation requests (HTML pages) → Network First, fallback to offline.html

const CACHE_NAME     = "bobscookies-v2";
const OFFLINE_URL    = "/offline.html";

// The backend API is a separate origin from the static frontend, in both prod
// and dev. Matching by host (rather than by a path-prefix allowlist, which
// previously missed routes like /fan-favorites and /admin/* and let them fall
// through to the Cache First static-asset handler below) guarantees every API
// request — present or future — is always network-only and never cached.
const API_HOSTS = ["bobscookies.onrender.com", "127.0.0.1:8000", "localhost:8000"];

// Assets to cache immediately on install
const PRECACHE_URLS = [
  "/",
  "/offline.html",
  "/manifest.json",
];


// ── Install ────────────────────────────────────────────────────────────────────
// Pre-cache the shell and the offline fallback page.
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS))
  );
  // Activate immediately rather than waiting for old tabs to close
  self.skipWaiting();
});


// ── Activate ───────────────────────────────────────────────────────────────────
// Delete old caches from previous versions so they don't take up storage.
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    )
  );
  // Take control of all open tabs immediately
  self.clients.claim();
});


// ── Fetch ──────────────────────────────────────────────────────────────────────
self.addEventListener("fetch", event => {
  const { request } = event;
  const url         = new URL(request.url);

  // ── Skip non-GET requests (POST, PUT, DELETE, etc.) ──
  if (request.method !== "GET") return;

  // ── Skip chrome-extension and non-http(s) requests ──
  if (!url.protocol.startsWith("http")) return;

  // ── Skip Vite HMR websocket in development ──
  if (url.pathname.startsWith("/@")) return;

  // ── API calls: network only, never cached, never served from cache ──
  // These are the FastAPI backend endpoints. Always hit the network so the
  // admin panel (and everything else) never sees stale data.
  if (API_HOSTS.includes(url.host)) {
    event.respondWith(fetch(request));
    return;
  }

  // ── Navigation requests (HTML page loads): Network First ──
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL)
      )
    );
    return;
  }

  // ── Static assets (JS, CSS, fonts, images): Cache First ──
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      // Not in cache — fetch from network and cache for next time
      return fetch(request).then(response => {
        // Only cache successful responses
        if (!response || response.status !== 200 || response.type === "opaque") {
          return response;
        }
        const cloned = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, cloned));
        return response;
      });
    })
  );
});
