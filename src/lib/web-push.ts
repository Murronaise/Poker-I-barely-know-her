// Server-only: sends notifications to browsers/home-screen installs of the
// website via the Web Push protocol (Apple, Google and Mozilla push services).
// Sister of the Expo sender in push.ts; sendPushToUsers() calls both.
//
// Env vars:
//   * VAPID_PRIVATE_KEY          — required to send (Vercel → Settings → Environment Variables)
//   * SUPABASE_SERVICE_ROLE_KEY  — required (it needs a service-role client passed in)
//
// Never throws: failures are collected into `errors`. Subscriptions the push
// service reports as gone (HTTP 404/410) are deleted.

import webpush, { type WebPushError } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from "@/lib/web-push-config";
import type { PushMessage, PushResult } from "@/lib/push";
import { createRsvpActionToken } from "@/lib/rsvp-action-token";
import { alertFrom } from "@/lib/groups/alerts";

type SubscriptionRow = { endpoint: string; user_id: string; p256dh: string; auth: string };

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
  asked: PushMessage,
  sb: SupabaseClient,
): Promise<PushResult> {
  const result: PushResult = { sent: 0, errors: [] };
  if (userIds !== "all" && userIds.length === 0) return result;

  let query = sb.from("web_push_subscriptions").select("endpoint, user_id, p256dh, auth");
  if (userIds !== "all") query = query.in("user_id", Array.from(new Set(userIds)));
  let subs: SubscriptionRow[];
  try {
    const { data, error } = await query;
    if (error) {
      result.errors.push(`web push: loading subscriptions failed: ${error.message}`);
      return result;
    }
    subs = (data ?? []) as SubscriptionRow[];
  } catch (err) {
    result.errors.push(
      `web push: loading subscriptions failed: ${err instanceof Error ? err.message : String(err)}`,
    );
    return result;
  }
  if (subs.length === 0) return result;

  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!privateKey) {
    result.errors.push("web push: VAPID_PRIVATE_KEY is not set on the server");
    return result;
  }

  const { message, mark, titleFor } = await alertFrom(sb, subs.map((s) => s.user_id), asked);
  const basePayload = {
    title: message.title,
    body: message.body,
    url: message.webUrl ?? message.url ?? "/",
    // The phone makes its label for a vote out of this, so each group has its own.
    ...(message.type ? { type: `${message.type}${mark}` } : {}),
    // The date these buttons answer for, so the service worker can give each
    // date its own notification (a second "Game on" must not replace the first).
    ...(message.rsvp ? { rsvpDate: message.rsvp.lastDate } : {}),
    ...(message.tag ? { tag: message.tag } : {}),
  };
  // One-tap RSVP: each user gets their own signed token (the service worker
  // has no session cookie). Payloads stay well under the 4 KB web push cap.
  const payloadCache = new Map<string, string>();
  const payloadFor = (userId: string): string => {
    const hit = payloadCache.get(userId);
    if (hit) return hit;
    let payload: string;
    const theirs = { ...basePayload, title: titleFor(userId) };
    try {
      if (message.rsvp) {
        const rsvpToken = createRsvpActionToken(userId, message.rsvp.optionIds, message.rsvp.lastDate);
        payload = JSON.stringify({
          ...theirs,
          // iPhone ignores web push notification action buttons, so a tap
          // just opens `url` — point that at the one-tap RSVP page (F4)
          // instead of the generic calendar link, for this user's own
          // token. Other message types (no `rsvp`) keep basePayload.url.
          url: `/rsvp/${rsvpToken}`,
          rsvpToken,
        });
      } else {
        payload = JSON.stringify(theirs);
      }
    } catch (err) {
      // No token secret: send without buttons rather than not at all.
      result.errors.push(`web push: rsvp token: ${err instanceof Error ? err.message : String(err)}`);
      payload = JSON.stringify(theirs);
    }
    payloadCache.set(userId, payload);
    return payload;
  };
  const options: webpush.RequestOptions = {
    vapidDetails: { subject: VAPID_SUBJECT, publicKey: VAPID_PUBLIC_KEY, privateKey },
    TTL: message.keepForSeconds ?? 60 * 60 * 24, // keep trying for a day if the phone is offline
    urgency: "high",
  };

  const dead: string[] = [];
  const outcomes = await Promise.allSettled(
    subs.map((s) =>
      webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payloadFor(s.user_id), options),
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
      // Someone reinstalled or turned notifications off: tidied up below, and
      // not a failure (a cron run must not alert admins about it).
      dead.push(subs[i].endpoint);
      return;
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
