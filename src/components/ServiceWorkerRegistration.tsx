"use client";

// Registers `/sw.js` on the client so installs, push notifications and the
// offline screen work, and offers updates. Mounted once from the root layout;
// it produces no DOM of its own (the update prompt is a sonner toast).
//
// Updates: public/sw.js no longer calls skipWaiting() on install, so a new
// version installs in the background and then waits. When one is waiting we
// show "New version available — Refresh"; tapping Refresh posts SKIP_WAITING
// to it, and the page reloads once it has taken control (`controllerchange`).
// Updates are also checked whenever the app returns to the foreground, which
// is how a home-screen app that stays open for days still finds them.
//
// Push: on every app load, if this browser already holds a push subscription
// (notifications switched On), it is re-saved on the server through the
// idempotent register_web_push call, so a phone whose first save failed or
// whose push address changed starts receiving alerts again. The service worker
// also tells open pages when it had to re-subscribe (pushsubscriptionchange).
//
// Suppressed in development to avoid stale service workers caching a
// half-broken bundle while iterating.

import { useEffect } from "react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { ensureWebPushRegistered } from "@/lib/web-push-client";

const UPDATE_TOAST_ID = "sw-update-available";
// Don't re-check for an update more often than this when the app is
// foregrounded repeatedly (e.g. flicking between apps during a game).
const FOREGROUND_CHECK_INTERVAL_MS = 60 * 1000;

export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;

    let cancelled = false;
    let registration: ServiceWorkerRegistration | null = null;
    let reloadRequested = false;
    let lastCheck = Date.now();

    const applyUpdate = () => {
      const waiting = registration?.waiting;
      if (!waiting) {
        // Already activated (e.g. Refresh was tapped in another tab).
        window.location.reload();
        return;
      }
      reloadRequested = true;
      waiting.postMessage({ type: "SKIP_WAITING" });
    };

    const promptUpdate = () => {
      // No controller means this is the first install, not an update.
      if (cancelled || !navigator.serviceWorker.controller) return;
      toast("New version available", {
        id: UPDATE_TOAST_ID,
        description: "Refresh to get the latest Poker Tracker.",
        duration: Infinity,
        action: { label: "Refresh", onClick: applyUpdate },
      });
    };

    const watchInstalling = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed") promptUpdate();
      });
    };

    const onUpdateFound = () => watchInstalling(registration?.installing ?? null);

    const onControllerChange = () => {
      // Only reload when this tab asked for the update; a first install
      // (clients.claim) also fires controllerchange and must not reload.
      if (!reloadRequested) return;
      reloadRequested = false;
      window.location.reload();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible" || !registration) return;
      if (Date.now() - lastCheck < FOREGROUND_CHECK_INTERVAL_MS) return;
      lastCheck = Date.now();
      registration.update().catch(() => {
        // Offline or the server hiccuped; the next foreground will retry.
      });
    };

    const resaveWebPush = () => {
      if (cancelled) return;
      void ensureWebPushRegistered(createSupabaseBrowserClient());
    };

    const onWorkerMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "PUSH_SUBSCRIPTION_CHANGED") resaveWebPush();
    };

    const register = async () => {
      try {
        // updateViaCache "none": always re-check sw.js itself so push
        // handler fixes reach installed home-screen apps promptly.
        const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        if (cancelled) return;
        registration = reg;
        reg.active?.postMessage({ type: "KEEP_OFFLINE", build: process.env.APP_BUILD });
        if (reg.waiting) promptUpdate();
        watchInstalling(reg.installing);
        reg.addEventListener("updatefound", onUpdateFound);
        resaveWebPush();
      } catch (err) {
        // Failures here are non-fatal — the app works without the SW;
        // only PWA install, push and the offline screen are affected.
        console.warn("[sw] registration failed", err);
      }
    };

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    navigator.serviceWorker.addEventListener("message", onWorkerMessage);
    document.addEventListener("visibilitychange", onVisibilityChange);
    register();

    return () => {
      cancelled = true;
      registration?.removeEventListener("updatefound", onUpdateFound);
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
      navigator.serviceWorker.removeEventListener("message", onWorkerMessage);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return null;
}
