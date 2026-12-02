// Server-only: sends notifications to browsers/home-screen installs of the
// website via the Web Push protocol (Apple, Google and Mozilla push services).
// Sister of the Expo sender in push.ts; sendPushToUsers() calls both.
//
// Env vars:
//   * VAPID_PRIVATE_KEY          — required to send (Vercel → Settings → Environment Variables)
//   * SUPABASE_SERVICE_ROLE_KEY  — required (via createSupabaseServiceClient)
//
// Never throws: failures are collected into `errors`. Subscriptions the push
// service reports as gone (HTTP 404/410) are deleted.

import webpush, { type WebPushError } from "web-push";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from "@/lib/web-push-config";
import type { PushMessage, PushResult } from "@/lib/push";

type SubscriptionRow = { endpoint: string; p256dh: string; auth: string };

/** Host only, so logs never contain the full (capability-bearing) endpoint. */
function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "invalid-endpoint";
  }
}

export async function sendWebPushToUsers(
  userIds: string[] | "all",
  message: PushMessage,
): Promise<PushResult> {
  const result: PushResult = { sent: 0, errors: [] };
  if (userIds !== "all" && userIds.length === 0) return result;

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    result.errors.push(`web push: ${err instanceof Error ? err.message : String(err)}`);
    return result;
  }

  let query = sb.from("web_push_subscriptions").select("endpoint, p256dh, auth");
  if (userIds !== "all") query = query.in("user_id", Array.from(new Set(userIds)));
  const { data, error } = await query;
  if (error) {
    result.errors.push(`web push: loading subscriptions failed: ${error.message}`);
    return result;
  }
  const subs = (data ?? []) as SubscriptionRow[];
  if (subs.length === 0) return result;

  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) {
    result.errors.push("web push: VAPID_PRIVATE_KEY is not set on the server");
    return result;
  }

  const payload = JSON.stringify({
    title: message.title,
    body: message.body,
    url: message.webUrl ?? message.url ?? "/",
  });
  const options: webpush.RequestOptions = {
    vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey },
    TTL: 60 * 60 * 24, // keep trying for a day if the phone is offline
    urgency: "high",
  };

  const dead: string[] = [];
  const outcomes = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, options),
    ),
  );
  outcomes.forEach((outcome, i) => {
    if (outcome.status === "fulfilled") {
      result.sent++;
      return;
    }
    const err = outcome.reason as Partial<WebPushError> & { message?: string };
    const status = err.statusCode;
    if (status === 404 || status === 410) {
      dead.push(subs[i].endpoint);
    }
    result.errors.push(
      `web push: ${endpointHost(subs[i].endpoint)}: ${status ?? "error"}${err.message ? ` (${err.message.slice(0, 120)})` : ""}`,
    );
  });

  if (dead.length > 0) {
    const { error: delErr } = await sb.from("web_push_subscriptions").delete().in("endpoint", dead);
    if (delErr) result.errors.push(`web push: pruning ${dead.length} expired subscription(s) failed: ${delErr.message}`);
  }

  return result;
}
