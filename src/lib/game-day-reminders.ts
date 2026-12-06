// Game-day push reminder (server-only).
//
// Called once a day from the poll-housekeeping cron (08:00 UTC). When today
// (UK date) is a confirmed game date (a push_sends "game-confirmed" row, see
// /api/push/game-confirmed), everyone reachable who said yes, or hasn't
// answered, gets "Poker tonight — N in so far". Anyone who said no is left
// alone. Players who haven't answered also get the one-tap "I'm in" /
// "I'm out" buttons.
//
// Once per date: a push_sends "game-day" row (ref = YYYY-MM-DD) is claimed
// before sending and released again if nothing at all could be delivered,
// so a manual re-run of the cron can retry.
//
// Players who switched "Game day" off are dropped inside sendPushToUsers.

import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { sendPushToUsers, type PushResult } from "@/lib/push";
import {
  claimPushSend,
  fetchPushSendRefs,
  formatStartTime,
  reachablePushUserIds,
  releasePushSend,
  todayIsoLondon,
} from "@/lib/push-sends";

export type GameDayReminderResult =
  | { skipped: true; reason: string; date: string }
  | {
      skipped: false;
      date: string;
      inCount: number;
      recipients: { in: number; unanswered: number };
      sent: number;
      errors: string[];
    };

export async function sendGameDayReminders(now: Date = new Date()): Promise<GameDayReminderResult> {
  const date = todayIsoLondon(now);
  const sb = createSupabaseServiceClient();

  const confirmed = await fetchPushSendRefs(sb, "game-confirmed", [date]);
  if (confirmed.error) throw new Error(`confirmed dates: ${confirmed.error}`);
  if (!confirmed.refs.has(date)) return { skipped: true, reason: "no confirmed game today", date };

  // ---- Who's in / out? (every option on that date, like game-confirmed) ----
  const { data: optionRows, error: optionsErr } = await sb
    .from("poll_options")
    .select("id, start_time")
    .eq("game_date", date);
  if (optionsErr) throw new Error(`options fetch: ${optionsErr.message}`);
  const options = (optionRows ?? []) as { id: string; start_time: string | null }[];
  if (options.length === 0) return { skipped: true, reason: "no calendar option for today", date };
  const optionIds = options.map((o) => o.id);

  const { data: rsvpRows, error: rsvpErr } = await sb
    .from("rsvps")
    .select("user_id, response")
    .in("poll_option_id", optionIds);
  if (rsvpErr) throw new Error(`rsvps fetch: ${rsvpErr.message}`);
  const rsvps = (rsvpRows ?? []) as { user_id: string; response: string }[];
  const yes = new Set(rsvps.filter((r) => r.response === "yes").map((r) => r.user_id));
  const answered = new Set(rsvps.map((r) => r.user_id));

  const reachable = await reachablePushUserIds(sb);
  const inRecipients = reachable.filter((id) => yes.has(id));
  const unanswered = reachable.filter((id) => !answered.has(id));
  if (inRecipients.length + unanswered.length === 0) {
    return {
      skipped: false,
      date,
      inCount: yes.size,
      recipients: { in: 0, unanswered: 0 },
      sent: 0,
      errors: [],
    };
  }

  // ---- Once per date --------------------------------------------------------
  const claim = await claimPushSend(sb, "game-day", date);
  if (claim.status === "duplicate") return { skipped: true, reason: "already sent today", date };
  if (claim.status === "error") throw new Error(`claim: ${claim.error}`);

  // ---- Send -----------------------------------------------------------------
  const time = formatStartTime(options.find((o) => o.start_time)?.start_time);
  const inCount = yes.size;
  const title = `Poker tonight — ${inCount} in so far`;
  const starts = time ? `Starts ${time}. ` : "";
  const webUrl = `/games/poll?date=${date}`;
  const optionId = optionIds.length === 1 ? optionIds[0] : null;

  const empty: PushResult = { sent: 0, errors: [] };
  const [inResult, openResult] = await Promise.all([
    inRecipients.length > 0
      ? sendPushToUsers(inRecipients, {
          title,
          body: `${starts}See you there!`,
          url: "/",
          webUrl,
          type: "game-day",
        })
      : Promise.resolve(empty),
    unanswered.length > 0
      ? sendPushToUsers(unanswered, {
          title,
          body: `${starts}Are you in?`,
          url: "/",
          webUrl,
          type: "game-day",
          // Buttons only when the date maps to a single calendar option, so
          // "I'm in" can't land on a stray duplicate poll.
          ...(optionId ? { rsvp: { optionIds: [optionId], lastDate: date } } : {}),
        })
      : Promise.resolve(empty),
  ]);
  const sent = inResult.sent + openResult.sent;
  const errors = [...inResult.errors, ...openResult.errors];

  if (sent === 0 && errors.length > 0) {
    const releaseErr = await releasePushSend(sb, "game-day", date);
    if (releaseErr) errors.push(`release: ${releaseErr}`);
  }

  return {
    skipped: false,
    date,
    inCount,
    recipients: { in: inRecipients.length, unanswered: unanswered.length },
    sent,
    errors,
  };
}
