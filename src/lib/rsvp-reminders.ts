// Game-weekend push reminders (server-only).
//
// Called once a day from the poll-housekeeping cron (08:00 UTC), but only
// does anything on a Monday. Finds the SOONEST upcoming first- or
// last-Friday-of-the-month weekend (the only weekends the group plays) and,
// as long as it isn't already confirmed, reminds every player with a
// registered phone who hasn't said "yes" to any day of that weekend to pick
// their days — every Monday between now and that weekend, not just once,
// so people have the whole week to decide (requested directly, 13 Dec 2026).
//
// Skipped (no reminder, no nudge) when the admin has already confirmed a
// date that weekend (a push_sends "game-confirmed" row, see
// /api/push/game-confirmed): that confirmation sent its own "Game on, are
// you in?" push, and there's nothing left to decide.
//
// All date maths uses UTC calendar parts so the server's TZ can't shift days.

import type { SupabaseClient } from "@supabase/supabase-js";
import { sendPushToUsers } from "@/lib/push";
import { settingsHere } from "@/lib/groups/settings";
import { upcomingFirstAndLastWeekends, upcomingWeekends } from "@/lib/polls";
import {
  claimPushSend,
  fetchPushSendRefs,
  reachablePushUserIds,
  releasePushSend,
} from "@/lib/push-sends";
import { selectWeekendReminderRecipients } from "@/lib/reminder-recipients";
import { alertHosts } from "@/lib/admin-alert";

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

/** "Fri 26 – Sun 28 Dec", or "Thu 31 Dec – Sun 3 Jan" across a month boundary. */
function formatNights(firstIso: string, lastIso: string): string {
  const first = new Date(`${firstIso}T00:00:00Z`);
  const last = new Date(`${lastIso}T00:00:00Z`);
  const sameMonth = first.getUTCMonth() === last.getUTCMonth();
  const from = first.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    ...(sameMonth ? {} : { month: "short" }),
    timeZone: "UTC",
  });
  const to = last.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  return firstIso === lastIso ? to : `${from} – ${to}`;
}

export async function sendGameWeekendReminders(
  sb: SupabaseClient,
  now: Date = new Date(),
): Promise<GameWeekendReminderResult> {
  const todayIso = isoDate(now);

  // ---- Only on a Monday ------------------------------------------------------
  if (now.getUTCDay() !== 1) {
    return { skipped: true, reason: "today is not Monday", target: todayIso };
  }

  // ---- Which weekend? --------------------------------------------------------
  // The soonest upcoming first/last weekend, however far off — not fixed to
  // "4 days from today" any more, so the same weekend gets a reminder on
  // every Monday leading up to it. upcomingFirstAndLastWeekends works on
  // local calendar parts; its Friday is rebuilt into this file's own UTC
  // date maths immediately below so the rest of the function is unaffected.
  // A group that plays every week is asked about this one.
  const { weeks, days } = settingsHere();
  const slot = (weeks === "every" ? upcomingWeekends : upcomingFirstAndLastWeekends)(now, 1)[0];
  if (!slot) {
    return { skipped: true, reason: "no upcoming first/last weekend found", target: todayIso };
  }
  const friday = utcDate(slot.friday.getFullYear(), slot.friday.getMonth(), slot.friday.getDate());
  const fridayIso = isoDate(friday);

  // Thu to Mon. Thursday is only a night before a bank holiday Friday, and
  // Monday is for bank-holiday weekends.
  // One that plays on a Tuesday or Wednesday has them too, as on Polls (playable-weekends.ts).
  const midweek = days.includes(2) || days.includes(3);
  const weekendDates = (midweek ? [-3, -2, -1, 0, 1, 2, 3] : [-1, 0, 1, 2, 3]).map((i) =>
    utcDate(friday.getUTCFullYear(), friday.getUTCMonth(), friday.getUTCDate() + i),
  );
  const weekendIsos = weekendDates.map(isoDate);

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
  // A Thu–Mon span can cross New Year, so look up every year involved.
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
  if (optionIds.length === 0) {
    return { skipped: true, reason: "no calendar dates that weekend", target: fridayIso };
  }
  const nights = options.map((o) => o.game_date).sort();
  const lastOptionDate = nights[nights.length - 1];
  const when = formatNights(nights[0], lastOptionDate);

  // ---- Admin nudge: remember to post this on WhatsApp too -----------------
  // Some players only ever see the WhatsApp group, not an app push, so Toby
  // asked for his own reminder alongside the player one below — same
  // weekends (a real, still-open playing weekend), same cadence, but fires
  // even if every reachable app user already has an answer (recipients.length
  // below can be 0 while WhatsApp stragglers still need the nudge). Keyed by
  // (today, weekend) rather than just the weekend, so it repeats every
  // Monday until the weekend is confirmed, not just once.
  const whatsappClaim = await claimPushSend(sb, "whatsapp-reminder-nudge", `${todayIso}:${fridayIso}`);
  if (whatsappClaim.status === "claimed") {
    try {
      await alertHosts(
        sb,
        "Post the voting reminder on WhatsApp",
        `${when}. Don't forget to nudge the group chat too.`,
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

  // ---- Once per Monday, for this weekend ------------------------------------
  // Keyed by (today, weekend), not just the weekend, so the same upcoming
  // weekend gets a fresh reminder every Monday instead of only once.
  const claim = await claimPushSend(sb, "weekend-reminder", `${todayIso}:${fridayIso}`);
  if (claim.status === "duplicate") {
    return { skipped: true, reason: "already sent this Monday for this weekend", target: fridayIso };
  }
  if (claim.status === "error") throw new Error(`claim: ${claim.error}`);

  // ---- Send ----------------------------------------------------------------
  const count = inCount;
  const countText = count === 0 ? "No one's in yet." : `${count} in so far.`;
  const body = `${when}. ${countText} Tap to pick your days.`;

  // Opted-out players are dropped inside sendPushToUsers (type), so
  // `recipients` below is "reachable and not in yet", before preferences.
  // The buttons answer every calendar date that weekend at once; tapping
  // the body opens the calendar at that weekend to pick single days.
  let sent = 0;
  const errors: string[] = [];
  try {
    const res = await sendPushToUsers(recipients, {
      title: midweek ? "Poker nights coming up" : "Poker weekend coming up",
      body,
      url: "/",
      webUrl: `/games/poll?date=${fridayIso}`,
      type: "rsvp-reminder",
      rsvp: { optionIds, lastDate: lastOptionDate },
    }, sb);
    sent = res.sent;
    errors.push(...res.errors);
  } catch (err) {
    errors.push(`send: ${err instanceof Error ? err.message : String(err)}`);
  }

  // Nothing got through: free the claim so a re-run can try again.
  if (sent === 0 && errors.length > 0) {
    const releaseErr = await releasePushSend(sb, "weekend-reminder", `${todayIso}:${fridayIso}`);
    if (releaseErr) errors.push(`release: ${releaseErr}`);
  }

  return { skipped: false, weekend: fridayIso, recipients: recipients.length, sent, errors };
}
