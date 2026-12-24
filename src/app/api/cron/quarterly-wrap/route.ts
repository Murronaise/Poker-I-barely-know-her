// Quarterly "Season Wrap" push cron (backlog F10's wrap half). Reuses
// Awards Night's scoring (src/lib/awards.ts's computeQuarterAwards), scoped
// to a quarter instead of a year. Each group has its own champion, and only its
// own people hear about it (src/lib/groups/every.ts).
//
// Runs daily (vercel.json) — there is no "every 1 Jan/Apr/Jul/Oct" cron
// schedule, so the route itself decides whether today is worth acting on
// (src/lib/quarterly-wrap.ts's quarterToWrapToday: true for the first
// WRAP_SEND_WINDOW_DAYS days of a new quarter). A quarter still in progress
// never gets a wrap — quarterToWrapToday only ever returns an
// `isSeasonFinished` season.
//
// Idempotent the same way settlement-reminders/rsvp-reminders already are:
// a `push_sends` row ("quarterly-wrap", "<season id>", e.g. "2026-Q4") is
// claimed BEFORE sending, so a double cron fire — or the cron catching the
// same quarter again tomorrow inside its catch-up window — can never send
// the same quarter's wrap twice. If nothing could actually be delivered
// (no reachable device at all), the claim is released so a later day in the
// window can retry.
//
// DB: no new table (per the backlog's own "DB: no" promise) — this reads
// the same effective games list every other award/season view already
// reads, and writes only to `push_sends` (existing table) and `cron_runs`
// (F5's table; see cron-run.ts — fails soft, logs only, if that migration
// hasn't been applied in this environment, exactly like every other cron
// route built against it this session).
//
// Auth: same `Authorization: Bearer <CRON_SECRET>` gate as every other cron
// route (src/lib/cron-auth.ts). `?dryRun=1` reports what would be sent
// without sending anything, recording any send, or updating cron_runs.

import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { forEachGroup, forTheOwner, howItWent } from "@/lib/groups/every";
import { requireCronAuth } from "@/lib/cron-auth";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { fetchAliasMapOrThrow } from "@/lib/aliases-db";
import { applyAliasesToGames } from "@/lib/player-aliases";
import { computeQuarterAwards } from "@/lib/awards";
import { buildWrapPush, quarterToWrapToday } from "@/lib/quarterly-wrap";
import { claimPushSend, releasePushSend } from "@/lib/push-sends";
import { sendPushToUsers } from "@/lib/push";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { alertAdmins } from "@/lib/admin-alert";

export const dynamic = "force-dynamic";

const JOB_NAME = "quarterly-wrap";

async function runWrap(sb: SupabaseClient, { dryRun, now }: { dryRun: boolean; now: Date }) {
  const season = quarterToWrapToday(now);
  if (!season) {
    return { ok: true, dryRun, sent: false, reason: "no quarter boundary today" };
  }

  // forceRefresh: same reasoning as settlement-reminders — a warm server
  // instance's module-level cache must not drive a once-a-quarter send off
  // stale data.
  // Stats, so admin name merges apply ("Tobby" and "Toby" are one player).
  // Throws on a failed read so a bad read can't announce the wrong champion.
  const games = applyAliasesToGames(
    await fetchEffectiveGamesOrThrow(sb, true),
    await fetchAliasMapOrThrow(sb),
  );
  const wrap = computeQuarterAwards(games, season, now);
  const push = buildWrapPush(season, wrap);
  if (!push) {
    return {
      ok: true,
      dryRun,
      sent: false,
      season: season.id,
      reason: "nobody qualifies for the Quarter Champion award",
    };
  }

  if (dryRun) {
    return { ok: true, dryRun, sent: false, season: season.id, wouldSend: push };
  }

  const ref = season.id;
  const claim = await claimPushSend(sb, "quarterly-wrap", ref);
  if (claim.status === "duplicate") {
    return { ok: true, dryRun, sent: false, season: season.id, reason: "already sent" };
  }
  if (claim.status === "error") {
    return { ok: false, dryRun, sent: false, season: season.id, error: claim.error };
  }

  const result = await sendPushToUsers("all", {
    title: push.title,
    body: push.body,
    url: "/",
    webUrl: push.webUrl,
    // Closest existing switch: "Results" ("when a game you played is
    // settled"). No new notification type/column is added for this — the
    // backlog's own scope rule ("no new settings UI, no new DB") — so a
    // player who already turned Results off also skips the quarterly wrap,
    // rather than getting a brand-new, unswitchable push.
    type: "results",
  }, sb);
  if (result.sent === 0) {
    const releaseErr = await releasePushSend(sb, "quarterly-wrap", ref);
    return {
      ok: result.errors.length === 0,
      dryRun,
      sent: false,
      season: season.id,
      errors: result.errors,
      released: !releaseErr,
    };
  }
  return {
    ok: result.errors.length === 0,
    dryRun,
    sent: true,
    season: season.id,
    count: result.sent,
    errors: result.errors,
  };
}

/** Some phones not getting it isn't the job failing. Nobody getting it is. */
const wrapOutcome = (r: { ok: boolean; sent: boolean; error?: string; errors?: string[] }) =>
  r.ok || r.sent ? { ok: true } : { ok: false, error: r.error ?? r.errors?.join(", ") ?? "failed" };

async function handle(req: NextRequest) {
  const auth = requireCronAuth(req);
  if (auth) return auth;
  const dryRunParam = req.nextUrl.searchParams.get("dryRun");
  const dryRun = dryRunParam === "1" || dryRunParam === "true";
  try {
    const now = new Date();
    const done = await forEachGroup((sb) => runWrap(sb, { dryRun, now }), { now });
    const outcome = howItWent(done, wrapOutcome);
    if (!dryRun) {
      const sb = tryCreateServiceClient();
      if (sb) await recordCronRun(sb, JOB_NAME, outcome);
      if (!outcome.ok) await alertAdmins("Scheduled job failed", `${JOB_NAME}: ${outcome.error}`);
    }
    return NextResponse.json({ ok: outcome.ok, ...forTheOwner(done) });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[quarterly-wrap] failed", err);
    if (!dryRun) {
      const sb = tryCreateServiceClient();
      if (sb) await recordCronRun(sb, JOB_NAME, { ok: false, error: message });
      try {
        await alertAdmins("Scheduled job failed", `${JOB_NAME}: ${message}`);
      } catch (alertErr) {
        console.error("[quarterly-wrap] admin alert failed", alertErr);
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
