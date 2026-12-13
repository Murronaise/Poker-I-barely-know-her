// Daily poll-housekeeping cron — verdict pass only.
//
// What it does:
//   For each open poll, pick the leading option among its still-future
//   game dates (suggestWinner: most yes, then most maybe, then earliest).
//   Decide based on the leader's distance from today:
//     - leader.game_date <= today+7 AND yes >= min_players → CONFIRM that
//       option (lock in, RSVP stays open on the confirmed date only).
//     - latest viable option.game_date <= today+7 AND no option has hit
//       quorum → CANCEL the poll.
//     - otherwise → leave open; wait for more votes.
//   This is per-option dynamic so a single poll spanning two weekends
//   can lock the early or late option independently as the calendar
//   approaches each.
//
// Auto-confirm (year-round calendar poll): the verdict pass above never
// touches the "Yearly Calendar" poll's own status. Instead, every calendar
// date that is within the next 7 days (UK date, today included) and has at
// least DEFAULT_MIN_PLAYERS yes voters, and isn't already confirmed, is
// locked in via confirmDate (src/lib/game-confirm.ts), exactly as if the
// admin had pressed "Confirm this date" (push_sends "game-confirmed" row +
// "Game on" pushes), with no one excluded. Reported as `summary.autoConfirm`.
// Since the cron runs once a day (08:00 UTC), a date that reaches quorum
// later in the day is picked up the next morning.
//
// ?dryRun=1: only the auto-confirm step runs, read-only — it lists what would
// be confirmed (and how many would be notified). No verdicts, no writes, no
// pushes, no reminders.
//
// Also: after the verdict pass, sends the game-weekend push reminder (see
// src/lib/rsvp-reminders.ts) every Monday leading up to the soonest
// upcoming first/last weekend of the month, until it's confirmed. Its
// result is reported as `summary.reminders`. Then, on the
// day of a confirmed game, the "Poker tonight" push
// (src/lib/game-day-reminders.ts), reported as `summary.gameDay`.
//
// What it no longer does:
//   Auto-create polls. Polls are created by an admin from /games/poll/new.
//
// Trigger: configure Vercel Cron (or any external scheduler) to POST this
// endpoint daily. We accept GET too so curl-driven testing is trivial.
//
// Auth: the endpoint expects the shared secret in the `Authorization`
// header (`Bearer <token>`), which Vercel Cron sends automatically. It is
// NOT accepted in the URL. The secret is read from the `CRON_SECRET` env var
// (see src/lib/cron-auth.ts). Missing secret = 500, mismatched token = 401.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { requireCronAuth } from "@/lib/cron-auth";
import {
  DEFAULT_MIN_PLAYERS,
  tallyPoll,
  type PollWithDetails,
  type PollOption,
} from "@/lib/polls";
import { sendGameWeekendReminders } from "@/lib/rsvp-reminders";
import { sendGameDayReminders } from "@/lib/game-day-reminders";
import { confirmDate, type ConfirmDateResult } from "@/lib/game-confirm";
import { addDaysIso, AUTO_CONFIRM_WINDOW_DAYS, selectAutoConfirmDates } from "@/lib/auto-confirm";
import { fetchPushSendRefs, todayIsoLondon } from "@/lib/push-sends";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { alertAdmins } from "@/lib/admin-alert";

export const dynamic = "force-dynamic";

const JOB_NAME = "poll-housekeeping";

async function runHousekeeping() {
  // The service client bypasses RLS — required because cron runs anonymous
  // server-side and the writes (poll status) are admin-gated.
  const sb = createSupabaseServiceClient();

  const summary = {
    cancelled: [] as string[],
    confirmed: [] as string[],
    errors: [] as string[],
  };

  const now = new Date();
  const todayIso = now.toISOString().split("T")[0];
  const verdictCutoffIso = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];

  // Pull every open poll whose earliest Friday is within reach. Polls
  // whose earliest option is still > 7 days out aren't actionable today.
  const { data: candidates, error: candidatesErr } = await sb
    .from("polls")
    .select(
      // Disambiguate the embed — there are two FKs between polls and
      // poll_options (poll_options.poll_id and polls.confirmed_option_id).
      "id, created_by, created_at, updated_at, weekend_start_date, status, confirmed_option_id, min_players, parent_poll_id, notes, options:poll_options!poll_options_poll_id_fkey(*), rsvps(*)",
    )
    .eq("status", "open")
    .lte("weekend_start_date", verdictCutoffIso);
  if (candidatesErr) {
    summary.errors.push(`verdict candidates fetch: ${candidatesErr.message}`);
  }

  for (const poll of (candidates ?? []) as unknown as PollWithDetails[]) {
    // Empty scaffold polls (created but never populated) get skipped —
    // they're not "rejected by quorum", they're just unfinished.
    if (poll.options.length === 0) continue;

    // Skip the yearly calendar poll — it should never be confirmed or cancelled by cron.
    // (Its individual dates are auto-confirmed separately, see runAutoConfirm.)
    if (poll.notes && poll.notes.includes("Yearly Calendar")) continue;

    const threshold = poll.min_players ?? DEFAULT_MIN_PLAYERS;

    // Only consider options whose game_date hasn't already passed.
    const viable = poll.options.filter((o) => o.game_date >= todayIso);
    if (viable.length === 0) {
      // Every option is in the past — cancel so it stops cluttering the
      // open list.
      const { error: cancelErr } = await sb
        .from("polls")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", poll.id);
      if (cancelErr) {
        summary.errors.push(`cancel-stale ${poll.id}: ${cancelErr.message}`);
        continue;
      }
      summary.cancelled.push(poll.id);
      continue;
    }

    // Tally yes/maybe per option, then pick the leader among viable
    // options only.
    const tallies = tallyPoll(poll);
    const leader: PollOption = [...viable].sort((a, b) => {
      const ta = tallies.get(a.id)!;
      const tb = tallies.get(b.id)!;
      if (tb.yes !== ta.yes) return tb.yes - ta.yes;
      if (tb.maybe !== ta.maybe) return tb.maybe - ta.maybe;
      return a.game_date.localeCompare(b.game_date);
    })[0];
    const leaderYes = tallies.get(leader.id)?.yes ?? 0;

    // Is the leader actually inside the 7-day verdict window?
    const leaderInWindow = leader.game_date <= verdictCutoffIso;
    // Is EVERY remaining option inside the window? If so, time's up.
    const latestViableDate = viable
      .map((o) => o.game_date)
      .sort()
      .at(-1)!;
    const windowExpired = latestViableDate <= verdictCutoffIso;

    if (leaderInWindow && leaderYes >= threshold) {
      const { error: confirmErr } = await sb
        .from("polls")
        .update({
          status: "confirmed",
          confirmed_option_id: leader.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", poll.id);
      if (confirmErr) {
        summary.errors.push(`confirm ${poll.id}: ${confirmErr.message}`);
        continue;
      }
      summary.confirmed.push(poll.id);
    } else if (windowExpired) {
      // No remaining option can still gather more votes — cancel.
      const { error: cancelErr } = await sb
        .from("polls")
        .update({ status: "cancelled", updated_at: new Date().toISOString() })
        .eq("id", poll.id);
      if (cancelErr) {
        summary.errors.push(`cancel ${poll.id}: ${cancelErr.message}`);
        continue;
      }
      summary.cancelled.push(poll.id);
    }
    // else: there's still a later option outside the verdict window —
    // wait, votes might still come in for it.
  }

  return summary;
}

// Auto-confirm calendar dates that reached quorum within the next 7 days.
// Never changes any poll's status. Never throws.
async function runAutoConfirm(dryRun: boolean, now: Date = new Date()) {
  const today = todayIsoLondon(now);
  const cutoff = addDaysIso(today, AUTO_CONFIRM_WINDOW_DAYS);
  const threshold = DEFAULT_MIN_PLAYERS;
  const out = {
    dryRun,
    window: { from: today, to: cutoff },
    threshold,
    candidates: [] as { date: string; optionId: string; yes: number }[],
    results: [] as ConfirmDateResult[],
    errors: [] as string[],
  };
  try {
    const sb = createSupabaseServiceClient();

    // The yearly poll(s) covering the window (it can cross New Year).
    // One night per weekend: look at whole Fri-Mon weekends, including the
    // days just before today and just after the window, so a night that is
    // already confirmed (or still to come) is taken into account.
    const rangeStart = addDaysIso(today, -3);
    const rangeEnd = addDaysIso(cutoff, 3);
    const yearIsos = Array.from(
      new Set([rangeStart, today, cutoff, rangeEnd].map((d) => `${d.slice(0, 4)}-01-01`)),
    );
    const { data: pollRows, error: pollsErr } = await sb
      .from("polls")
      .select("id, notes")
      .in("weekend_start_date", yearIsos);
    if (pollsErr) throw new Error(`calendar polls fetch: ${pollsErr.message}`);
    const pollIds = ((pollRows ?? []) as { id: string; notes: string | null }[])
      .filter((p) => p.notes?.includes("Yearly Calendar"))
      .map((p) => p.id);
    if (pollIds.length === 0) return out;

    const { data: optionRows, error: optionsErr } = await sb
      .from("poll_options")
      .select("id, game_date")
      .in("poll_id", pollIds)
      .gte("game_date", rangeStart)
      .lte("game_date", rangeEnd)
      .order("game_date")
      .order("id");
    if (optionsErr) throw new Error(`calendar options fetch: ${optionsErr.message}`);
    const options = (optionRows ?? []) as { id: string; game_date: string }[];
    if (options.length === 0) return out;

    const { data: rsvpRows, error: rsvpErr } = await sb
      .from("rsvps")
      .select("poll_option_id, user_id, response")
      .in(
        "poll_option_id",
        options.map((o) => o.id),
      );
    if (rsvpErr) throw new Error(`rsvps fetch: ${rsvpErr.message}`);

    // Every date in the range, not just calendar-option dates: a night
    // confirmed by hand counts even if it has no option row here.
    const rangeDates: string[] = [];
    for (let d = rangeStart; d <= rangeEnd; d = addDaysIso(d, 1)) rangeDates.push(d);
    const confirmed = await fetchPushSendRefs(sb, "game-confirmed", rangeDates);
    if (confirmed.error) throw new Error(`confirmed dates: ${confirmed.error}`);

    out.candidates = selectAutoConfirmDates({
      options,
      rsvps: (rsvpRows ?? []) as { poll_option_id: string; user_id: string; response: string }[],
      confirmedDates: confirmed.refs,
      today,
      threshold,
    });

    for (const pick of out.candidates) {
      const result = await confirmDate(sb, pick.optionId, { actorUserId: null, dryRun });
      out.results.push(result);
      if (!result.ok) out.errors.push(`confirm ${pick.date}: ${result.error}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[poll-housekeeping] auto-confirm failed", err);
    out.errors.push(message);
  }
  return out;
}

// Game-weekend push reminders ride along on this daily cron. Runs AFTER the
// verdict pass and never throws, so a push failure can't affect verdicts.
async function runReminders() {
  try {
    return await sendGameWeekendReminders();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[poll-housekeeping] game-weekend reminders failed", err);
    return { skipped: true as const, reason: "error", error: message };
  }
}

async function runGameDay() {
  try {
    return await sendGameDayReminders();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[poll-housekeeping] game-day reminder failed", err);
    return { skipped: true as const, reason: "error", error: message };
  }
}

async function runAll() {
  const summary = await runHousekeeping();
  // Before the reminders, so a freshly confirmed weekend doesn't also get a
  // "get your votes in" nudge.
  const autoConfirm = await runAutoConfirm(false);
  const reminders = await runReminders();
  const gameDay = await runGameDay();
  return { ...summary, autoConfirm, reminders, gameDay };
}

function isDryRun(req: NextRequest): boolean {
  const v = req.nextUrl.searchParams.get("dryRun");
  return v === "1" || v === "true";
}

// ?dryRun=1 is a manual diagnostic run (no writes, no pushes) — it doesn't
// count as "the job ran" for the cron_runs bookkeeping below, so a one-off
// test can't overwrite the real Admin "Last run" status, and a failed
// dry-run test doesn't page the admin.
async function handle(req: NextRequest) {
  const auth = requireCronAuth(req);
  if (auth) return auth;
  const dryRun = isDryRun(req);
  try {
    if (dryRun) {
      const autoConfirm = await runAutoConfirm(true);
      return NextResponse.json({ ok: true, dryRun: true, summary: { autoConfirm } });
    }
    const summary = await runAll();
    const sb = tryCreateServiceClient();
    if (sb) await recordCronRun(sb, JOB_NAME, { ok: true });
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[${JOB_NAME}] failed`, err);
    if (!dryRun) {
      const sb = tryCreateServiceClient();
      if (sb) await recordCronRun(sb, JOB_NAME, { ok: false, error: message });
      try {
        await alertAdmins("Scheduled job failed", `${JOB_NAME}: ${message}`);
      } catch (alertErr) {
        console.error(`[${JOB_NAME}] admin alert failed`, alertErr);
      }
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function POST(req: NextRequest) {
  return handle(req);
}
