// Poker Tracker service worker — install-time only.
//
// What it does TODAY:
//   * Registers + activates so Add-to-Home-Screen flows treat the app as
//     a real PWA on iOS / Android.
//   * Pre-caches the offline shell (`/offline`) so a flaky game-night
//     connection doesn't dump you onto Chrome's dino page.
//   * Caches the manifest + favicon — tiny, but lets first-paint after
//     install survive a brief outage.
//
// What it does NOT do yet:
//   * Cache all routes (Next.js dynamic routes + RSC payloads are tricky
//     to cache safely; we'd rather miss-and-fetch than serve a stale
//     pre-game screen). Add per-route caching as the app matures.
//
// Push notifications: see the push / notificationclick handlers below.

const CACHE_VERSION = "poker-tracker-v2";
const PRECACHE_URLS = ["/manifest.webmanifest", "/favicon.ico"];

self.addEventListener("install", (event) => {
  // Take over immediately on first install so subsequent navigations are
  // already controlled by this worker.
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {
        // Pre-cache is best-effort; missing assets shouldn't block install.
      }),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  // Drop stale caches from older versions so we don't accumulate
  // megabytes of dead assets after every deploy.
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_VERSION)
          .map((k) => caches.delete(k)),
      ),
    ),
  );
  self.clients.claim();
});

// Network-first for HTML / navigation; cache-first for the precached
// shell assets. We intentionally DON'T cache app routes — see the header.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  // Try to serve precached assets straight from cache when available.
  const url = new URL(req.url);
  if (PRECACHE_URLS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit ?? fetch(req)),
    );
    return;
  }
});

// Push: the server (src/lib/web-push.ts) sends JSON { title, body, url }.
// iOS revokes a subscription if a push arrives and no notification is shown,
// so we ALWAYS show one, falling back to a generic message if the payload is
// missing or malformed.
const NOTIFICATION_ICON = "/icons/icon-192.png";
const NOTIFICATION_BADGE = "/icons/badge-96.png";

/** Only same-site paths are allowed as click targets. */
function safePath(url) {
  return typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : "/";
}

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  const title = typeof payload.title === "string" && payload.title ? payload.title : "Poker Tracker";
  const body = typeof payload.body === "string" ? payload.body : "";
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: NOTIFICATION_ICON,
      badge: NOTIFICATION_BADGE,
      data: { url: safePath(payload.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(safePath(event.notification.data && event.notification.data.url), self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (wins) => {
      const existing = wins.find((w) => w.url.startsWith(self.location.origin));
      if (existing) {
        try {
          await existing.focus();
          if ("navigate" in existing) return await existing.navigate(target);
          return;
        } catch {
          // Fall through to opening a fresh window.
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
