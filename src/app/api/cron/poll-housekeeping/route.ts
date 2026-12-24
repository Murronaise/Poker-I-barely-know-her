// Daily poll-housekeeping cron.
//
// Auto-confirm (year-round calendar poll): every calendar date that is
// within the next N days (UK date, today included) and has at least
// the quorum of yes voters (both set by the admin on Admin > Auto-confirm,
// defaulting to 7 days and 4 votes; see src/lib/auto-confirm-settings.ts),
// and isn't already confirmed (or cancelled by an admin), is locked in
// via confirmDate (src/lib/game-confirm.ts), exactly as if the admin had
// pressed "Confirm this date" (push_sends "game-confirmed" row + "Game on"
// pushes), with no one excluded. Reported as `summary.autoConfirm`. Since
// the cron runs once a day (08:00 UTC), a date that reaches quorum later in
// the day is picked up the next morning.
//
// ?dryRun=1: only the auto-confirm step runs, read-only — it lists what would
// be confirmed (and how many would be notified). No writes, no pushes, no
// reminders.
//
// First of all it adds any night missing from the calendar, such as one before
// a bank holiday (src/lib/calendar-top-up.ts), reported as `summary.calendar`.
//
// Also: sends the game-weekend push reminder (see src/lib/rsvp-reminders.ts)
// every Monday leading up to the soonest upcoming first/last weekend of the
// month, until it's confirmed. Its result is reported as `summary.reminders`.
// Then, on the day of a confirmed game, the "Poker tonight" push
// (src/lib/game-day-reminders.ts), reported as `summary.gameDay`.
//
// If last night's game was never ended, the hosts get a nudge
// (src/lib/unfinished-games.ts), reported as `summary.unfinished`.
//
// Last, it checks the drop-out alert's own once-a-minute timer (in the database, see
// src/lib/drop-outs.ts) is getting through, reported as `summary.dropOuts`.
//
// What it no longer does (removed G1, 14 Dec 2026 — the weekend-by-weekend
// poll system is gone, only the Yearly Calendar is used now):
//   The old per-weekend "verdict pass" that confirmed/cancelled individual
//   weekend polls by tallying their options' yes/maybe votes against a
//   7-day window. Its rows stay in the `polls`/`poll_options`/`rsvps` tables
//   (old data, never deleted) but nothing confirms or cancels them anymore.
//   Auto-create polls — polls were created by an admin from /games/poll/new
//   (also removed G1); the Yearly Calendar never needs a "create" step.
//
// Trigger: configure Vercel Cron (or any external scheduler) to POST this
// endpoint daily. We accept GET too so curl-driven testing is trivial.
//
// Auth: the endpoint expects the shared secret in the `Authorization`
// header (`Bearer <token>`), which Vercel Cron sends automatically. It is
// NOT accepted in the URL. The secret is read from the `CRON_SECRET` env var
// (see src/lib/cron-auth.ts). Missing secret = 500, mismatched token = 401.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { requireCronAuth } from "@/lib/cron-auth";
import { loadAutoConfirmSettingsStatus } from "@/lib/auto-confirm-settings";
import { sendGameWeekendReminders } from "@/lib/rsvp-reminders";
import { sendGameDayReminders } from "@/lib/game-day-reminders";
import { confirmDate, type ConfirmDateResult } from "@/lib/game-confirm";
import { catchUpDropOuts } from "@/lib/drop-outs";
import { addDaysIso, selectAutoConfirmDates } from "@/lib/auto-confirm";
import { withGroup } from "@/lib/groups/now";
import { GROUP_ONE } from "@/lib/groups/wall";
import { topUpCalendars, type TopUpResult } from "@/lib/calendar-top-up";
import { fetchPushSendRefs, todayIsoLondon } from "@/lib/push-sends";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { alertAdmins } from "@/lib/admin-alert";
import { housekeepingOutcome } from "@/lib/cron-outcome";
import { remindUnfinishedGames } from "@/lib/unfinished-games";

export const dynamic = "force-dynamic";

const JOB_NAME = "poll-housekeeping";

// Auto-confirm calendar dates that reached quorum within the configured window.
// Never changes any poll's status. Never throws.
async function runAutoConfirm(dryRun: boolean, now: Date = new Date()) {
  const today = todayIsoLondon(now);
  // Admin-tunable (Admin > Auto-confirm); 4 votes / 7 days until it's been changed.
  const { settings, available } = await loadAutoConfirmSettingsStatus(createSupabaseServiceClient());
  const { quorum: threshold, windowDays } = settings;
  const cutoff = addDaysIso(today, windowDays);
  const out = {
    dryRun,
    window: { from: today, to: cutoff },
    threshold,
    candidates: [] as { date: string; optionId: string; yes: number }[],
    results: [] as ConfirmDateResult[],
    errors: [] as string[],
  };
  // The host may need more people than the defaults, and everybody's told once a night's
  // locked in. Better to leave it until tomorrow than to do it by the wrong rule.
  if (!available) {
    out.errors.push("couldn't read the rule for locking in nights, so none were");
    return out;
  }
  try {
    const sb = createSupabaseServiceClient();

    // The yearly poll(s) covering the window (it can cross New Year).
    // One night per weekend: look at whole Thu-Mon weekends, including the
    // days just before today and just after the window, so a night that is
    // already confirmed (or still to come) is taken into account.
    const rangeStart = addDaysIso(today, -4);
    const rangeEnd = addDaysIso(cutoff, 4);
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
    // Fails closed: better to confirm nothing than to undo an admin's cancel.
    const cancelled = await fetchPushSendRefs(sb, "game-cancelled", rangeDates);
    if (cancelled.error) throw new Error(`cancelled dates: ${cancelled.error}`);

    out.candidates = selectAutoConfirmDates({
      options,
      rsvps: (rsvpRows ?? []) as { poll_option_id: string; user_id: string; response: string }[],
      confirmedDates: confirmed.refs,
      cancelledDates: cancelled.refs,
      today,
      threshold,
      windowDays,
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

// Game-weekend push reminders ride along on this daily cron. Runs AFTER
// auto-confirm and never throws, so a push failure can't affect it.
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

async function runUnfinished() {
  try {
    const sb = tryCreateServiceClient();
    if (!sb) throw new Error("no database access");
    return await remindUnfinishedGames(sb);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[poll-housekeeping] unfinished-game reminder failed", err);
    return { skipped: true as const, reason: "error", error: message };
  }
}

async function runCalendarTopUp(): Promise<TopUpResult> {
  const sb = tryCreateServiceClient();
  if (!sb) return { added: [], error: "no database access" };
  return withGroup(GROUP_ONE, () => topUpCalendars(sb, todayIsoLondon()));
}

async function runDropOuts(): Promise<{ error?: string }> {
  const sb = tryCreateServiceClient();
  return sb ? catchUpDropOuts(sb) : { error: "no database access" };
}

async function runAll() {
  const calendar = await runCalendarTopUp();
  // Before the reminders, so a freshly confirmed date doesn't also get a
  // "get your votes in" nudge.
  const autoConfirm = await runAutoConfirm(false);
  const reminders = await runReminders();
  const gameDay = await runGameDay();
  const unfinished = await runUnfinished();
  // After "Poker tonight", which asks the maybes as well, so nobody's asked twice.
  const dropOuts = await runDropOuts();
  return { calendar, autoConfirm, reminders, gameDay, unfinished, dropOuts };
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
    // It may have added nights or locked one in.
    revalidateTag(NEXT_GAME_TAG, { expire: 0 });
    const outcome = housekeepingOutcome(summary);
    const sb = tryCreateServiceClient();
    if (sb) await recordCronRun(sb, JOB_NAME, outcome);
    if (!outcome.ok) await alertAdmins("Scheduled job failed", `${JOB_NAME}: ${outcome.error}`);
    return NextResponse.json({ ok: outcome.ok, summary });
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
