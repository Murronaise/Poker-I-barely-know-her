// Poker Tracker service worker.
//
// What it does:
//   * Registers + activates so Add-to-Home-Screen flows treat the app as
//     a real PWA on iOS / Android.
//   * Pre-caches a branded offline screen (`/offline`) plus the build CSS /
//     JS / font files its HTML references, so a flaky game-night connection
//     shows our own "you're offline" page instead of the browser's error page.
//   * Page navigations are network-first: the live page whenever the network
//     answers, the cached `/offline` page only when it doesn't.
//   * Caches the manifest + favicon — tiny, but lets first-paint after
//     install survive a brief outage.
//   * Updates wait for the user: a new version installs in the background
//     and stays "waiting" until the "New version available" toast
//     (src/components/ServiceWorkerRegistration.tsx) posts SKIP_WAITING.
//
// What it does NOT do:
//   * Cache app routes or RSC payloads, apart from a host's own table and
//     "Start a game" (see TABLE_CACHE). Those hold no results: everything on
//     them is filled in by the page itself.
//
// Push notifications: see the push / notificationclick handlers below.

const CACHE_VERSION = "poker-tracker-v8";
// Which release the kept offline page came from (see keepOffline).
const OFFLINE_BUILD = "/offline-build";
// The host's "Start a game" and live table, for nights with no signal. Only made
// when the page asks (KEEP_TABLE, src/lib/no-signal.ts), and wiped at log out.
const TABLE_CACHE = "poker-table-v1";
// Each other group has one of its own, named after its code.
const GROUP_CODE = /^[A-Za-z0-9_-]{8,64}$/;
const tableCache = (code) => (code ? `${TABLE_CACHE}:${code}` : TABLE_CACHE);
const isTableCache = (name) => name === TABLE_CACHE || name.startsWith(`${TABLE_CACHE}:`);
const CREATE_URL = "/games/create";
// Any game's table does for all of them: the page reads which game it is from the address.
const TABLE_URL = "/games/no-signal";
const NOT_A_TABLE = new Set(["create", "poll", "history", "points"]);
const MAX_TABLE_FILES = 220;
// With a copy to fall back on, one bar of signal isn't worth waiting on for longer.
const TABLE_PATIENCE_MS = 6000;
const OFFLINE_URL = "/offline";
// Not the big ones: the turning trophies, the filmed lessons and the vault door.
const SMALL_PICTURE = /^\/(?:icons\/brass|looks|vault(?!\/(?:turn|how|login)\/))\/.+\.(?:webp|png|svg)$/;
const PRECACHE_URLS = ["/manifest.webmanifest", "/favicon.ico", "/pictures/scene-offline.webp"];

// Build files (`/_next/static/...`) named in the offline page's HTML, both in
// tags and inside the inline RSC payload (`static/chunks/...` without the
// `/_next/` prefix). Their names are content-hashed, so a copy cached at
// install time is always safe to serve.
const STATIC_ASSET_RE = /(?:\/_next\/)?(static\/(?:chunks|css|media)\/[^"'\\\s()<>]+)/g;
const STATIC_ASSET_EXT_RE = /\.(?:css|js|woff2?)(?:\?|$)/;
const MAX_OFFLINE_ASSETS = 80;

// Last resort when even `/offline` isn't cached (e.g. its precache failed).
const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#0E1117">
<title>Offline | Poker Tracker</title>
<style>
  html,body{margin:0;height:100%;background:#0E1117;color:#FAFAFA;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
  main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;box-sizing:border-box}
  p{margin:0;color:rgba(255,255,255,.55)}
  .eyebrow{font-size:11px;font-weight:900;letter-spacing:.2em;text-transform:uppercase;color:#39FF14}
  h1{margin:0;font-size:28px;font-weight:900;letter-spacing:-.02em}
  a{margin-top:12px;padding:14px 24px;border-radius:16px;border:1px solid rgba(57,255,20,.4);background:rgba(57,255,20,.1);color:#39FF14;font-weight:900;letter-spacing:.15em;text-transform:uppercase;text-decoration:none}
</style>
</head>
<body>
<main>
  <p class="eyebrow">No connection</p>
  <h1>You're offline</h1>
  <p>Check your Wi-Fi or mobile data, then try again.</p>
  <a href="">Try again</a>
</main>
</body>
</html>`;

function offlineAssetUrls(html) {
  const urls = new Set();
  for (const match of html.matchAll(STATIC_ASSET_RE)) {
    const url = "/_next/" + match[1].replace(/&amp;/g, "&");
    if (STATIC_ASSET_EXT_RE.test(url)) urls.add(url);
    if (urls.size >= MAX_OFFLINE_ASSETS) break;
  }
  return [...urls];
}

async function precache() {
  const cache = await caches.open(CACHE_VERSION);
  // Everything is best-effort and per-file: one failed asset must neither
  // block install nor stop the rest from being cached.
  await Promise.all(
    PRECACHE_URLS.map((url) =>
      cache.add(new Request(url, { cache: "reload" })).catch(() => {}),
    ),
  );
  try {
    const res = await fetch(new Request(OFFLINE_URL, { cache: "reload" }));
    // A redirected response can't be used to answer a navigation.
    if (!res.ok || res.redirected) return false;
    const html = await res.clone().text();
    const wanted = offlineAssetUrls(html);
    // Its files first, so a good copy is never swapped for one with no styling.
    const got = await Promise.all(wanted.map((url) => cache.add(url).then(() => true, () => false)));
    const whole = got.every(Boolean);
    if (!whole && (await cache.match(OFFLINE_URL))) return false;
    await cache.put(OFFLINE_URL, res);
    const old = (await cache.keys()).filter((req) => {
      const at = new URL(req.url);
      return at.pathname.startsWith("/_next/") && !wanted.includes(at.pathname + at.search);
    });
    await Promise.all(old.map((req) => cache.delete(req)));
    return whole;
  } catch {
    // No offline screen this time; navigations fall back to the inline HTML.
    return false;
  }
}

// Sent by every page load. This file rarely changes, so without it a phone went
// on showing the offline page of whichever release it first saw.
async function keepOffline(build) {
  const cache = await caches.open(CACHE_VERSION);
  const had = await cache.match(OFFLINE_BUILD);
  if (had && (await had.text()) === build) return;
  if (await precache()) await cache.put(OFFLINE_BUILD, new Response(build));
}

self.addEventListener("install", (event) => {
  // No skipWaiting() here. A first install has no old worker, so this one
  // activates straight away. An update waits until the user taps "Refresh"
  // in the update toast (the SKIP_WAITING message below), so an open app is
  // never switched to a new worker mid-game without asking.
  event.waitUntil(precache());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop stale caches from older versions so we don't accumulate
      // megabytes of dead assets after every deploy.
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => k !== CACHE_VERSION && !isTableCache(k)).map((k) => caches.delete(k)),
      );
      // Navigation preload starts the page request while this worker boots,
      // so routing navigations through it doesn't make them slower.
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable().catch(() => {});
      }
      await self.clients.claim();
    })(),
  );
});

// Sent by the "New version available → Refresh" toast.
self.addEventListener("message", (event) => {
  const data = event.data;
  if (data === "SKIP_WAITING" || (data && data.type === "SKIP_WAITING")) {
    self.skipWaiting();
  }
  if (data && data.type === "KEEP_OFFLINE" && typeof data.build === "string") event.waitUntil(keepOffline(data.build));
  if (data && data.type === "FORGET_TABLE") {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(isTableCache).map((k) => caches.delete(k)))));
  }
  if (data && data.type === "KEEP_TABLE") {
    event.waitUntil(
      keepTable(typeof data.group === "string" && GROUP_CODE.test(data.group) ? data.group : null).then(
        (ok) => event.ports[0] && event.ports[0].postMessage({ ok }),
        () => event.ports[0] && event.ports[0].postMessage({ ok: false }),
      ),
    );
  }
});

// Both pages and every build file they can lead to, however deep. Nothing the
// phone already has is fetched again: a build file's name changes if it does.
async function keepTable(code) {
  const start = code ? `/g/${code}` : "";
  const pages = await Promise.all(
    [start + CREATE_URL, start + TABLE_URL].map(async (url) => {
      const res = await fetch(new Request(url, { cache: "reload", credentials: "same-origin" }));
      // Sent somewhere else (logged out, or not a host): there's nothing to keep.
      if (!res.ok || res.redirected) throw new Error("not for this person");
      return [url, res, await res.clone().text()];
    }),
  );
  const cache = await caches.open(tableCache(code));
  const wanted = new Set();
  let next = pages.flatMap((p) => offlineAssetUrls(p[2]));
  while (next.length > 0 && wanted.size < MAX_TABLE_FILES) {
    const batch = [...new Set(next)].filter((url) => !wanted.has(url)).slice(0, MAX_TABLE_FILES - wanted.size);
    batch.forEach((url) => wanted.add(url));
    const inside = [];
    for (let i = 0; i < batch.length; i += 6) {
      await Promise.all(
        batch.slice(i, i + 6).map(async (url) => {
          let res = await cache.match(url);
          if (!res) {
            // Its own copy, even of a file the offline page has: that one goes with the next version.
            res = (await caches.match(url)) || (await fetch(url));
            if (!res.ok) throw new Error("a file didn't come");
            await cache.put(url, res.clone());
          }
          if (/\.(?:js|css)(?:\?|$)/.test(url)) inside.push(...offlineAssetUrls(await res.text()));
        }),
      );
    }
    next = inside;
  }
  // Last, so a copy is only ever swapped for a whole one.
  await Promise.all(pages.map((p) => cache.put(p[0], p[1])));
  const old = (await cache.keys()).filter((req) => {
    const at = new URL(req.url);
    return at.pathname.startsWith("/_next/") && !wanted.has(at.pathname + at.search);
  });
  await Promise.all(old.map((req) => cache.delete(req)));
  return true;
}

/** The kept page for this address, if there is one. */
async function keptPage(url) {
  const match = url.pathname.match(/^(\/g\/([^/]+))?\/games\/([^/]+)\/?$/);
  if (!match) return null;
  const [, start = "", code, page] = match;
  if (code !== undefined && !GROUP_CODE.test(code)) return null;
  if (page !== "create" && NOT_A_TABLE.has(page)) return null;
  return (await caches.match(start + (page === "create" ? CREATE_URL : TABLE_URL), { cacheName: tableCache(code) })) || null;
}

async function networkFirstNavigation(event) {
  const kept = await keptPage(new URL(event.request.url)).catch(() => null);
  const load = async () => (await event.preloadResponse) || (await fetch(event.request));
  try {
    if (!kept) return await load();
    return await Promise.race([
      load(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("too slow")), TABLE_PATIENCE_MS)),
    ]);
  } catch {
    if (kept) return kept;
    const cached = await caches.match(OFFLINE_URL);
    return (
      cached ||
      new Response(OFFLINE_FALLBACK_HTML, {
        status: 503,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      })
    );
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Page loads: network-first, offline screen only when the network fails.
  // Successful responses are NOT cached — see the header.
  if (req.mode === "navigate") {
    event.respondWith(networkFirstNavigation(event));
    return;
  }

  // Tiny precached shell assets: cache-first.
  if (PRECACHE_URLS.includes(url.pathname)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
    return;
  }

  // The icons and the table's small pictures: the network, with a copy for when there's
  // no signal, or the bar and a host's table show broken pictures.
  // shortcut: only what this phone has already seen; list them in keepTable if one's ever missing.
  if (SMALL_PICTURE.test(url.pathname)) {
    event.respondWith(
      fetch(req).then(
        (res) => {
          if (res.status === 200) {
            const copy = res.clone();
            event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.put(url.pathname, copy)).catch(() => {}));
          }
          return res;
        },
        () => caches.match(url.pathname).then((hit) => hit || Response.error()),
      ),
    );
    return;
  }

  // Build files: always the network (plus the browser's own HTTP cache). Our
  // copy is only a backstop so the offline screen can still load its CSS, JS
  // and fonts with no connection.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      // Not there any more counts too: a kept page can be older than the site.
      fetch(req).then(
        (res) => (res.ok ? res : caches.match(req).then((hit) => hit || res)),
        () => caches.match(req).then((hit) => hit || Response.error()),
      ),
    );
  }
});

// Push: the server (src/lib/web-push.ts) sends JSON
//   { title, body, url, type?, tag?, rsvpToken?, rsvpDate? }.
// iOS revokes a subscription if a push arrives and no notification is shown,
// so we ALWAYS show one, falling back to a generic message if the payload is
// missing or malformed.
//
// One-tap RSVP: when the payload carries `rsvpToken`, the notification gets
// "I'm in" / "I'm out" buttons. Tapping one POSTs the token to
// /api/rsvp/quick (the worker has no session cookie; the signed token is the
// auth) and replaces the notification with a confirmation. Browsers without
// notification actions (iPhone) ignore the buttons; a tap on the body opens
// `url`, which points at that weekend on the calendar.
const NOTIFICATION_ICON = "/icons/icon-192.png";
const NOTIFICATION_BADGE = "/icons/badge-96.png";
const RSVP_ACTIONS = [
  { action: "rsvp-yes", title: "I'm in" },
  { action: "rsvp-no", title: "I'm out" },
];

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
  const rsvpToken =
    typeof payload.rsvpToken === "string" && payload.rsvpToken.length < 2000 ? payload.rsvpToken : null;
  const options = {
    body,
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_BADGE,
    data: { url: safePath(payload.url), rsvpToken },
  };
  if (rsvpToken) {
    options.actions = RSVP_ACTIONS;
    // A later push about the same thing (same type AND same date) replaces
    // this one; a different date gets its own notification. renotify makes the
    // replacement buzz instead of landing silently.
    const kind = typeof payload.type === "string" ? payload.type : "rsvp";
    const date = typeof payload.rsvpDate === "string" ? payload.rsvpDate.slice(0, 10) : "";
    options.tag = "rsvp:" + kind + (date ? ":" + date : "");
    options.renotify = true;
  } else if (typeof payload.tag === "string" && payload.tag) {
    options.tag = payload.tag.slice(0, 100);
    options.renotify = true;
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

// The push service rotated or expired this phone's subscription. Re-subscribe
// with the same key, then tell any open page to save the new address on the
// server (the worker has no login). If no page is open, the app does the same
// on its next load (src/components/ServiceWorkerRegistration.tsx), because it
// re-saves whatever subscription the browser currently holds.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const oldKey =
          event.oldSubscription && event.oldSubscription.options
            ? event.oldSubscription.options.applicationServerKey
            : null;
        const current = await self.registration.pushManager.getSubscription();
        if (!current && oldKey) {
          await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: oldKey,
          });
        }
      } catch {
        // Couldn't re-subscribe here; the app will do it on next open.
      }
      const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      wins.forEach((w) => w.postMessage({ type: "PUSH_SUBSCRIPTION_CHANGED" }));
    })(),
  );
});

async function quickRsvp(token, response, url) {
  let title;
  let body;
  try {
    const res = await fetch("/api/rsvp/quick", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, response }),
      credentials: "omit",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      title = res.status === 410 ? "Too late to answer here" : "Couldn't save your answer";
      body = "Tap to open the calendar and answer there.";
    } else if (response === "yes") {
      title = "You're in ✓";
      body =
        typeof json.inCount === "number"
          ? `${json.inCount} in so far. Tap to see the calendar.`
          : "Tap to see the calendar.";
    } else {
      title = "You're out";
      body = `${typeof json.told === "string" ? json.told : "Thanks for letting everyone know."} Tap to change your mind.`;
    }
  } catch {
    title = "Couldn't save your answer";
    body = "No connection. Tap to open the calendar and answer there.";
  }
  await self.registration.showNotification(title, {
    body,
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_BADGE,
    tag: "rsvp-result",
    data: { url },
  });
}

async function openOrFocus(target) {
  const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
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
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const path = safePath(data.url);
  if ((event.action === "rsvp-yes" || event.action === "rsvp-no") && typeof data.rsvpToken === "string") {
    event.waitUntil(quickRsvp(data.rsvpToken, event.action === "rsvp-yes" ? "yes" : "no", path));
    return;
  }
  const target = new URL(path, self.location.origin).href;
  event.waitUntil(openOrFocus(target));
});
