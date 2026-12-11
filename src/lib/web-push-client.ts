// Browser-only: keep this phone's web push subscription saved on the server.
//
// A subscription can exist in the browser while the server has no row for it
// (the save failed on weak signal, the login had expired, or the phone's push
// service rotated its address). This re-sends the CURRENT browser subscription
// through the existing idempotent register_web_push upsert, so a phone that
// shows "Notifications: On" really is on.
//
// It never creates a subscription or asks for permission: it only re-saves one
// the browser already holds, and only when permission is granted.

import type { SupabaseClient } from "@supabase/supabase-js";

export type EnsureRegisteredResult =
  | { status: "registered" }
  | { status: "none" } // nothing to save: unsupported, not granted, or no subscription
  | { status: "signed-out" }
  | { status: "error"; message: string };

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
