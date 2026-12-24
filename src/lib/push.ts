// Server-only: sends push notifications to the companion phone app via the
// Expo push service. Uses the service-role client (bypasses RLS) to read
// device tokens from public.push_tokens, so never import this from a client
// component.
//
// Env vars:
//   * SUPABASE_SERVICE_ROLE_KEY — required (it needs a service-role client passed in)
//   * EXPO_ACCESS_TOKEN         — optional; only needed if "Enhanced push
//                                 security" is turned on for the Expo project.
//
// Behaviour:
//   * Messages are POSTed in chunks of at most 100 (Expo's per-request cap).
//   * 429 / 5xx / network failures are retried once; 4xx are not.
//   * Tickets come back in the same order as the messages. A ticket with
//     details.error === "DeviceNotRegistered" means the app was uninstalled
//     or the token is stale, so that token is deleted from push_tokens.
//   * Never throws: every failure is collected into `errors`.

import type { SupabaseClient } from "@supabase/supabase-js";
import { sendWebPushToUsers } from "@/lib/web-push";
import { alertFrom } from "@/lib/groups/alerts";
import { optedOutUserIds } from "@/lib/notification-prefs";
import { reachablePushUserIds } from "@/lib/push-sends";
import type { NotificationType } from "@/lib/notification-types";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK_SIZE = 100;
const RETRY_DEFAULT_DELAY_MS = 1000;
const RETRY_MAX_DELAY_MS = 5000;

export type PushMessage = {
  title: string;
  body: string;
  /** Route inside the phone app to open on tap. Defaults to "/". */
  url?: string;
  /** Website path to open on tap for home-screen/browser subscribers. Defaults to `url`. */
  webUrl?: string;
  /**
   * Which switchable notification this is. When set, users who turned that
   * type off (notification_preferences) are dropped. Omit for pushes that
   * always go out (e.g. the test push).
   */
  type?: NotificationType;
  /**
   * Adds one-tap "I'm in" / "I'm out" buttons (web push on browsers that
   * support notification actions, e.g. Android Chrome). Each recipient gets
   * their own signed token for these calendar options (see
   * src/lib/rsvp-action-token.ts). Browsers without actions (iPhone) just
   * open `webUrl` on tap.
   */
  rsvp?: { optionIds: string[]; lastDate: string };
  /**
   * A later alert with the same tag takes this one's place on the phone
   * instead of piling up (web push only). `rsvp` alerts already do that by date.
   */
  tag?: string;
  /** How long to keep trying a phone that's off or has no signal. A day unless it's old news sooner. */
  keepForSeconds?: number;
};

export type PushResult = {
  /** Number of notifications accepted (Expo "ok" tickets + web push 201s). */
  sent: number;
  errors: string[];
};

type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data: { url: string };
  sound: "default";
  channelId: string;
  priority: "high";
};

type ExpoTicket =
  | { status: "ok"; id: string }
  | {
      status: "error";
      message?: string;
      details?: { error?: string; [key: string]: unknown };
    };

type ExpoResponseBody = {
  data?: ExpoTicket[] | ExpoTicket;
  errors?: { code?: string; message?: string }[];
};

/** Show enough of a token to identify it in logs without leaking it. */
function maskToken(token: string): string {
  const open = token.indexOf("[");
  if (open >= 0) return `${token.slice(0, open + 1)}${token.slice(open + 1, open + 7)}…]`;
  return `${token.slice(0, 6)}…`;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryDelayMs(res: Response | null): number {
  const header = res?.headers.get("retry-after");
  const seconds = header ? Number(header) : NaN;
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(seconds * 1000, RETRY_MAX_DELAY_MS);
  }
  return RETRY_DEFAULT_DELAY_MS;
}

/**
 * POST one chunk to Expo. Retries once on 429 / 5xx / network error.
 * Returns the tickets (same order as `messages`) or an error string.
 */
async function postChunk(
  messages: ExpoMessage[],
): Promise<{ tickets: ExpoTicket[] } | { error: string }> {
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  };
  const accessToken = process.env.EXPO_ACCESS_TOKEN;
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let lastError = "unknown error";
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response | null = null;
    try {
      res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers,
        body: JSON.stringify(messages),
        cache: "no-store",
      });
    } catch (err) {
      lastError = `network error: ${errorMessage(err)}`;
      if (attempt === 0) {
        await sleep(RETRY_DEFAULT_DELAY_MS);
        continue;
      }
      return { error: lastError };
    }

    if (res.status === 429 || res.status >= 500) {
      const text = await res.text().catch(() => "");
      lastError = `HTTP ${res.status}${text ? `: ${text.slice(0, 300)}` : ""}`;
      if (attempt === 0) {
        await sleep(retryDelayMs(res));
        continue;
      }
      return { error: lastError };
    }

    let json: ExpoResponseBody | null = null;
    try {
      json = (await res.json()) as ExpoResponseBody;
    } catch {
      json = null;
    }

    if (!res.ok) {
      const detail =
        json?.errors?.map((e) => e.message ?? e.code).filter(Boolean).join("; ") ??
        "";
      return { error: `HTTP ${res.status}${detail ? `: ${detail}` : ""}` };
    }

    if (!json || json.data === undefined) {
      const detail =
        json?.errors?.map((e) => e.message ?? e.code).filter(Boolean).join("; ") ??
        "";
      return { error: `unexpected response${detail ? `: ${detail}` : ""}` };
    }

    // We always send an array, so Expo returns an array; tolerate a single
    // object for a one-message request just in case.
    const tickets = Array.isArray(json.data) ? json.data : [json.data];
    return { tickets };
  }
  return { error: lastError };
}

/**
 * Send a notification to every registered device of the given users, or of
 * everyone when `userIds === 'all'`. `sb` decides who can be reached: with a
 * group's client (src/lib/groups/service.ts) that's only its own members, "all" included.
 */
export async function sendPushToUsers(
  userIds: string[] | "all",
  message: PushMessage,
  sb: SupabaseClient,
): Promise<PushResult> {
  if (message.type) {
    const filtered = await applyPreferences(userIds, message.type, sb);
    if ("errors" in filtered) return filtered;
    userIds = filtered.userIds;
    if (userIds.length === 0) return { sent: 0, errors: [] };
  }
  // Phone app (Expo) and website (Web Push) subscribers, in parallel.
  const [expo, web] = await Promise.all([
    sendExpoPush(userIds, message, sb),
    sendWebPushToUsers(userIds, message, sb),
  ]);
  return { sent: expo.sent + web.sent, errors: [...expo.errors, ...web.errors] };
}

/**
 * Drop users who switched `type` off. "all" becomes an explicit list of
 * reachable users. Fails open if the preferences table can't be read.
 */
async function applyPreferences(
  userIds: string[] | "all",
  type: NotificationType,
  sb: SupabaseClient,
): Promise<{ userIds: string[] } | PushResult> {
  let ids: string[];
  if (userIds === "all") {
    try {
      ids = await reachablePushUserIds(sb);
    } catch (err) {
      return { sent: 0, errors: [`push: ${errorMessage(err)}`] };
    }
  } else {
    ids = Array.from(new Set(userIds));
  }
  const optedOut = await optedOutUserIds(sb, type);
  if (optedOut.error) {
    console.warn(`[push] couldn't read notification preferences (sending to everyone): ${optedOut.error}`);
  }
  return { userIds: ids.filter((id) => !optedOut.ids.has(id)) };
}

async function sendExpoPush(
  userIds: string[] | "all",
  message: PushMessage,
  sb: SupabaseClient,
): Promise<PushResult> {
  const result: PushResult = { sent: 0, errors: [] };

  if (userIds !== "all" && userIds.length === 0) return result;

  // ---- Load tokens ---------------------------------------------------------
  let tokens: string[] = [];
  const owner = new Map<string, string>();
  try {
    let query = sb.from("push_tokens").select("token, user_id");
    if (userIds !== "all") {
      query = query.in("user_id", Array.from(new Set(userIds)));
    }
    const { data, error } = await query;
    if (error) {
      result.errors.push(`push: loading tokens failed: ${error.message}`);
      return result;
    }
    for (const r of (data ?? []) as { token: string; user_id: string }[]) owner.set(r.token, r.user_id);
    tokens = [...owner.keys()];
  } catch (err) {
    result.errors.push(`push: loading tokens failed: ${errorMessage(err)}`);
    return result;
  }

  if (tokens.length === 0) return result;

  // ---- Send in chunks ------------------------------------------------------
  const url = message.url ?? "/";
  const { titleFor } = await alertFrom(sb, [...owner.values()], message);
  const deadTokens: string[] = [];

  for (let i = 0; i < tokens.length; i += CHUNK_SIZE) {
    const chunk = tokens.slice(i, i + CHUNK_SIZE);
    const messages: ExpoMessage[] = chunk.map((to) => ({
      to,
      title: titleFor(owner.get(to)!),
      body: message.body,
      data: { url },
      sound: "default",
      channelId: "default",
      priority: "high",
    }));

    const res = await postChunk(messages);
    if ("error" in res) {
      result.errors.push(
        `push: chunk of ${chunk.length} failed: ${res.error}`,
      );
      continue;
    }

    if (res.tickets.length !== chunk.length) {
      result.errors.push(
        `push: expected ${chunk.length} tickets, got ${res.tickets.length}`,
      );
    }

    chunk.forEach((token, idx) => {
      const ticket = res.tickets[idx];
      if (!ticket) return; // count mismatch already reported above
      if (ticket.status === "ok") {
        result.sent++;
        return;
      }
      const code = ticket.details?.error;
      // App uninstalled: pruned below, and not a failure.
      if (code === "DeviceNotRegistered") {
        deadTokens.push(token);
        return;
      }
      result.errors.push(
        `push: ${maskToken(token)}: ${code ?? "error"}${ticket.message ? ` (${ticket.message})` : ""}`,
      );
    });
  }

  // ---- Prune dead tokens ---------------------------------------------------
  if (deadTokens.length > 0) {
    try {
      const { error } = await sb.from("push_tokens").delete().in("token", deadTokens);
      if (error) {
        result.errors.push(`push: pruning ${deadTokens.length} dead token(s) failed: ${error.message}`);
      }
    } catch (err) {
      result.errors.push(`push: pruning dead tokens failed: ${errorMessage(err)}`);
    }
  }

  return result;
}
