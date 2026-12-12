// Browser-only web push helpers, shared by the Account page's notification
// card (src/components/NotificationSettings.tsx) and the Home dashboard's
// "Turn on game alerts" card (src/components/home/GameAlertsCard.tsx), via
// the shared status hook (src/lib/use-push-status.ts).
//
// iPhone rule: web push only exists once the site has been added to the Home
// Screen (iOS 16.4+), and the permission prompt must come from a tap, so the
// subscribe call below must run with no non-user-gesture await before
// Notification.requestPermission().

import type { SupabaseClient } from "@supabase/supabase-js";
import { VAPID_PUBLIC_KEY } from "@/lib/web-push-config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export type PushStatus =
  | "checking"
  | "needs-install" // iPhone/iPad in a browser tab: must add to Home Screen first
  | "unsupported"
  | "denied"
  | "off"
  | "on";

export type PushStatusResult = {
  status: PushStatus;
  /** The browser holds a subscription the server failed to re-save. */
  resaveFailed?: boolean;
};

export type EnsureRegisteredResult =
  | { status: "registered" }
  | { status: "none" } // nothing to save: unsupported, not granted, or no subscription
  | { status: "signed-out" }
  | { status: "error"; message: string };

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function getRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

/**
 * Remove this browser's subscription for the signed-in user. Call before
 * signing out so the next person on this device doesn't get our reminders.
 * Best effort: never throws.
 */
export async function unregisterThisBrowser(): Promise<void> {
  try {
    if (!pushSupported()) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await createSupabaseBrowserClient().rpc("unregister_web_push", { p_endpoint: sub.endpoint });
    await sub.unsubscribe();
  } catch {
    // ignore
  }
}

/**
 * Browser-only: keep this phone's web push subscription saved on the server.
 *
 * A subscription can exist in the browser while the server has no row for it
 * (the save failed on weak signal, the login had expired, or the phone's
 * push service rotated its address). This re-sends the CURRENT browser
 * subscription through the existing idempotent register_web_push upsert, so
 * a phone that shows "Notifications: On" really is on.
 *
 * It never creates a subscription or asks for permission: it only re-saves
 * one the browser already holds, and only when permission is granted.
 */
export async function ensureWebPushRegistered(
  supabase: SupabaseClient,
): Promise<EnsureRegisteredResult> {
  try {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return { status: "none" };
    }
    const reg = await navigator.serviceWorker.getRegistration("/");
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return { status: "none" };

    const { data } = await supabase.auth.getSession();
    if (!data.session) return { status: "signed-out" };

    const json = sub.toJSON();
    const { error } = await supabase.rpc("register_web_push", {
      p_endpoint: sub.endpoint,
      p_p256dh: json.keys?.p256dh ?? "",
      p_auth: json.keys?.auth ?? "",
      p_user_agent: navigator.userAgent,
    });
    if (error) return { status: "error", message: error.message };
    return { status: "registered" };
  } catch (err) {
    return { status: "error", message: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Work out the current push status for this browser: whether it's already
 * on, needs the iPhone home-screen install first, is unsupported, blocked,
 * or just not turned on yet. Re-saves an existing browser subscription the
 * server may have lost track of (see `ensureWebPushRegistered`) — when that
 * re-save fails, status is still "off" (so the UI offers the "Turn on"
 * button again), with `resaveFailed` set so the caller can explain why.
 */
export async function getPushStatus(supabase: SupabaseClient): Promise<PushStatusResult> {
  if (!pushSupported()) {
    return { status: isIOS() && !isStandalone() ? "needs-install" : "unsupported" };
  }
  if (Notification.permission === "denied") {
    return { status: "denied" };
  }
  try {
    const reg = await getRegistration();
    const sub = await reg.pushManager.getSubscription();
    if (!sub || Notification.permission !== "granted") {
      return { status: "off" };
    }
    const saved = await ensureWebPushRegistered(supabase);
    if (saved.status === "registered") return { status: "on" };
    return { status: "off", resaveFailed: true };
  } catch {
    return { status: "off" };
  }
}

/**
 * Ask for permission (must be called with no non-user-gesture await ahead of
 * it, straight from a click handler) and, once granted, subscribe this
 * browser/home-screen install and save it via the register_web_push RPC.
 *
 * Resolves to the resulting status ("on" once saved; "denied"/"off" if the
 * permission prompt wasn't granted) or throws if the subscribe/save step
 * itself fails after permission was granted.
 */
export async function subscribeToPush(supabase: SupabaseClient): Promise<PushStatus> {
  // Must be the first await after the tap on iOS.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return permission === "denied" ? "denied" : "off";
  }
  const reg = await getRegistration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));
  const json = sub.toJSON();
  const { error } = await supabase.rpc("register_web_push", {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_user_agent: navigator.userAgent,
  });
  if (error) throw new Error(error.message);
  return "on";
}
