// Game-weekend push reminders (server-only).
//
// Called once a day from the poll-housekeeping cron (08:00 UTC). When the
// Friday REMINDER_DAYS_BEFORE days from today is a first- or last-Friday-of-
// the-month weekend (the only weekends the group plays), every player with a
// registered phone who hasn't said "yes" to any day of that weekend gets a
// nudge to pick their days.
//
// Skipped when the admin has already confirmed a date that weekend (a
// push_sends "game-confirmed" row, see /api/push/game-confirmed): that
// confirmation sent its own "Game on, are you in?" push.
//
// All date maths uses UTC calendar parts so the server's TZ can't shift days.

import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { sendPushToUsers } from "@/lib/push";
import { isFirstOrLastWeekend } from "@/lib/polls";
import {
  claimPushSend,
  fetchPushSendRefs,
  reachablePushUserIds,
  releasePushSend,
} from "@/lib/push-sends";
import { selectWeekendReminderRecipients } from "@/lib/reminder-recipients";
import { alertAdmins } from "@/lib/admin-alert";

/** 4 days before the Friday = the Monday before the game weekend. */
export const REMINDER_DAYS_BEFORE = 4;

export type GameWeekendReminderResult =
  | { skipped: true; reason: string; target?: string }
  | {
      skipped: false;
      weekend: string; // Friday, YYYY-MM-DD
      recipients: number;
      sent: number;
      errors: string[];
    };

/** UTC midnight for the given calendar parts (day may overflow; Date.UTC normalises). */
function utcDate(year: number, monthIdx: number, day: number): Date {
  return new Date(Date.UTC(year, monthIdx, day));
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** "Fri 26 – Sun 28 Dec", or "Fri 30 Jan – Sun 1 Feb" across a month boundary. */
function formatWeekendRange(friday: Date, sunday: Date): string {
  const sameMonth = friday.getUTCMonth() === sunday.getUTCMonth();
  const fri = friday.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    ...(sameMonth ? {} : { month: "short" }),
    timeZone: "UTC",
  });
  const sun = sunday.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return `${fri} – ${sun}`;
}

export async function sendGameWeekendReminders(
  now: Date = new Date(),
): Promise<GameWeekendReminderResult> {
  // ---- Which weekend? ------------------------------------------------------
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate() + REMINDER_DAYS_BEFORE;
  const friday = utcDate(y, m, d);
  const fridayIso = isoDate(friday);

  if (friday.getUTCDay() !== 5) {
    return { skipped: true, reason: "target is not a Friday", target: fridayIso };
  }
  // isFirstOrLastWeekend works on local calendar parts; build a local date
  // from the UTC parts so the comparison is TZ-independent.
  const fridayLocal = new Date(
    friday.getUTCFullYear(),
    friday.getUTCMonth(),
    friday.getUTCDate(),
  );
  if (!isFirstOrLastWeekend(fridayLocal)) {
    return {
      skipped: true,
      reason: "not a first/last weekend of the month",
      target: fridayIso,
    };
  }

  // Fri, Sat, Sun, Mon (Mon covers bank-holiday weekends).
  const weekendDates = [0, 1, 2, 3].map((i) =>
    utcDate(friday.getUTCFullYear(), friday.getUTCMonth(), friday.getUTCDate() + i),
  );
  const weekendIsos = weekendDates.map(isoDate);
  const sunday = weekendDates[2];

  const sb = createSupabaseServiceClient();

  // ---- Already locked in? --------------------------------------------------
  // Fails open: if push_sends can't be read (e.g. migration not applied yet)
  // the reminder goes out as it always has.
  const confirmed = await fetchPushSendRefs(sb, "game-confirmed", weekendIsos);
  if (confirmed.error) {
    console.warn("[rsvp-reminders] couldn't check confirmed dates", confirmed.error);
  } else if (confirmed.refs.size > 0) {
    return {
      skipped: true,
      reason: `weekend already confirmed (${Array.from(confirmed.refs).sort().join(", ")})`,
      target: fridayIso,
    };
  }

  // ---- Yearly calendar poll(s) covering those dates ------------------------
  // A Fri–Mon span can cross New Year, so look up every year involved.
  const yearIsos = Array.from(
    new Set(weekendDates.map((wd) => `${wd.getUTCFullYear()}-01-01`)),
  );
  const { data: pollRows, error: pollsErr } = await sb
    .from("polls")
    .select("id, notes")
    .in("weekend_start_date", yearIsos);
  if (pollsErr) {
    throw new Error(`calendar polls fetch: ${pollsErr.message}`);
  }
  const polls = (pollRows ?? []) as { id: string; notes: string | null }[];
  // Prefer rows explicitly marked as the yearly calendar, in case an old
  // one-off poll happens to be keyed on a 1 January Friday.
  const calendarPolls = polls.filter((p) => p.notes?.includes("Yearly Calendar"));
  const pollIds = (calendarPolls.length > 0 ? calendarPolls : polls).map((p) => p.id);
  if (pollIds.length === 0) {
    return { skipped: true, reason: "no yearly calendar poll", target: fridayIso };
  }

  const { data: optionRows, error: optionsErr } = await sb
    .from("poll_options")
    .select("id, game_date")
    .in("poll_id", pollIds)
    .in("game_date", weekendIsos);
  if (optionsErr) {
    throw new Error(`calendar options fetch: ${optionsErr.message}`);
  }
  const options = (optionRows ?? []) as { id: string; game_date: string }[];
  const optionIds = options.map((o) => o.id);
  const lastOptionDate = options.map((o) => o.game_date).sort().at(-1) ?? weekendIsos[3];
  if (optionIds.length === 0) {
    return { skipped: true, reason: "no calendar dates that weekend", target: fridayIso };
  }

  // ---- Admin nudge: remember to post this on WhatsApp too -----------------
  // Some players only ever see the WhatsApp group, not an app push, so Toby
  // asked for his own reminder alongside the player one below — same
  // weekends (a real, still-open playing weekend), same cadence, but fires
  // even if every reachable app user already has an answer (recipients.length
  // below can be 0 while WhatsApp stragglers still need the nudge). Own
  // idempotency key so a cron retry doesn't nag him twice.
  const whatsappClaim = await claimPushSend(sb, "whatsapp-reminder-nudge", fridayIso);
  if (whatsappClaim.status === "claimed") {
    try {
      await alertAdmins(
        "Post the voting reminder on WhatsApp",
        `${formatWeekendRange(friday, sunday)} — don't forget to nudge the group chat too.`,
      );
    } catch (err) {
      console.warn("[rsvp-reminders] whatsapp nudge failed:", err);
    }
  } else if (whatsappClaim.status === "error") {
    console.warn("[rsvp-reminders] whatsapp nudge claim failed:", whatsappClaim.error);
  }

  // ---- Who's already in (or out)? ------------------------------------------
  const { data: rsvpRows, error: rsvpsErr } = await sb
    .from("rsvps")
    .select("user_id, poll_option_id, response")
    .in("poll_option_id", optionIds);
  if (rsvpsErr) {
    throw new Error(`rsvps fetch: ${rsvpsErr.message}`);
  }

  // ---- Who can we reach? ---------------------------------------------------
  // Phone-app tokens and website (home-screen) subscriptions both count.
  const reachable = await reachablePushUserIds(sb);
  const { recipients, inCount } = selectWeekendReminderRecipients({
    reachableUserIds: reachable,
    optionIds,
    rsvps: (rsvpRows ?? []) as { user_id: string; poll_option_id: string; response: string }[],
  });

  if (recipients.length === 0) {
    return { skipped: false, weekend: fridayIso, recipients: 0, sent: 0, errors: [] };
  }

  // ---- Once per weekend ----------------------------------------------------
  const claim = await claimPushSend(sb, "weekend-reminder", fridayIso);
  if (claim.status === "duplicate") {
    return { skipped: true, reason: "already sent for this weekend", target: fridayIso };
  }
  if (claim.status === "error") throw new Error(`claim: ${claim.error}`);

  // ---- Send ----------------------------------------------------------------
  const count = inCount;
  const countText = count === 0 ? "No one's in yet." : `${count} in so far.`;
  const body = `${formatWeekendRange(friday, sunday)}. ${countText} Tap to pick your days.`;

  // Opted-out players are dropped inside sendPushToUsers (type), so
  // `recipients` below is "reachable and not in yet", before preferences.
  // The buttons answer every calendar date that weekend at once; tapping
  // the body opens the calendar at that weekend to pick single days.
  let sent = 0;
  const errors: string[] = [];
  try {
    const res = await sendPushToUsers(recipients, {
      title: "Poker weekend coming up",
      body,
      url: "/",
      webUrl: `/games/poll?date=${fridayIso}`,
      type: "rsvp-reminder",
      rsvp: { optionIds, lastDate: lastOptionDate },
    });
    sent = res.sent;
    errors.push(...res.errors);
  } catch (err) {
    errors.push(`send: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Nothing got through: free the claim so a re-run can try again.
  if (sent === 0 && errors.length > 0) {
    const releaseErr = await releasePushSend(sb, "weekend-reminder", fridayIso);
    if (releaseErr) errors.push(`release: ${releaseErr}`);
  }

  return { skipped: false, weekend: fridayIso, recipients: recipients.length, sent, errors };
}
