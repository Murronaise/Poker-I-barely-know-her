// Weekly settlement-reminder cron (vercel.json: Mondays 10:00 UTC).
//
// What it does: walks the running ledger (every game vs game_settlements,
// see src/lib/ledger.ts) and, for every player who still owes the admin
// money from a game more than REMINDER_AFTER_DAYS old, sends a push
// notification to their phone app / home-screen site:
//
//   "You owe £12.50 from Sat 1 Nov — tap to pay."
//
// Tapping opens that game's history page (where the pay buttons are). With
// several unpaid games the amount is the running total and the link goes to
// the oldest one.
//
// Games with a pending "I've paid" claim (payment_claims) are skipped, as if
// settled, until the admin confirms or rejects the claim.
//
// Who counts as owing: the player's NET outstanding balance across all
// unsettled games is at least £1 in the admin's favour (so a player who is
// owed more than they owe isn't nagged), and their oldest unpaid game is
// older than the threshold. Player names are matched to accounts via
// users.player_name (case-insensitive) and player_aliases.
//
// At most once per player per ISO week: each send is recorded in push_sends
// (kind "settlement-reminder", ref "<user id>:<week>") before it goes out,
// so a manual re-run, or a future switch to a daily schedule, can't spam.
//
// Optional extra: if REMINDER_WEBHOOK_URL is set, the old admin summary
// (who owes / who is owed) is also posted there (Discord / Slack shape).
//
// Auth: same model as poll-housekeeping — `Authorization: Bearer
// <CRON_SECRET>` only (no `?token=`). Add `?dryRun=1` to see who would be reminded
// without sending anything or recording any sends.
//
// Env vars:
//   * CRON_SECRET                    — required
//   * SUPABASE_SERVICE_ROLE_KEY      — required (service client)
//   * REMINDER_AFTER_DAYS            — optional, default 7
//   * REMINDER_WEBHOOK_URL           — optional extra webhook
//   * REMINDER_MAX_PLAYERS           — optional cap for the webhook message

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { requireCronAuth } from "@/lib/cron-auth";
import { computeLedger, loadAllSettlements, type LedgerEntry } from "@/lib/ledger";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { ADMIN_PLAYER } from "@/lib/local-store";
import { sendPushToUsers } from "@/lib/push";
import { loadPendingClaimKeys } from "@/lib/payment-claims";
import {
  claimPushSend,
  formatGameDateShort,
  formatPounds,
  isoWeekKey,
  parseGameDate,
  releasePushSend,
  resolvePlayerUserIds,
} from "@/lib/push-sends";
import { recordCronRun, tryCreateServiceClient } from "@/lib/cron-run";
import { alertAdmins } from "@/lib/admin-alert";

export const dynamic = "force-dynamic";

const JOB_NAME = "settlement-reminders";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Don't nag over pennies of food rounding. */
const MIN_REMINDER_PENCE = 100;

function readNonNegative(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

type DatedSession = { gameId: string; date: string; pence: number; ts: number | null };

/** One reminder target: an account, plus every ledger row that maps to it. */
type UserBalance = {
  userId: string;
  names: string[];
  outstandingPence: number;
  sessions: DatedSession[];
};

type ReminderOutcome = {
  player: string;
  amount: string;
  games: number;
  oldest: string;
  body: string;
  webUrl: string;
  sent?: number;
  errors?: string[];
};

function datedSessions(entry: LedgerEntry): DatedSession[] {
  return entry.unsettled.map((s) => ({ ...s, ts: parseGameDate(s.date, s.gameId) }));
}

/** Oldest dated session among `sessions`, or null if none can be dated. */
function oldestOf(sessions: DatedSession[]): (DatedSession & { ts: number }) | null {
  let oldest: (DatedSession & { ts: number }) | null = null;
  for (const s of sessions) {
    if (s.ts === null) continue;
    if (!oldest || s.ts < oldest.ts) oldest = { ...s, ts: s.ts };
  }
  return oldest;
}

async function runReminder({ dryRun, now }: { dryRun: boolean; now: Date }) {
  const reminderAfterDays = readNonNegative(process.env.REMINDER_AFTER_DAYS, 7);
  const thresholdMs = reminderAfterDays * DAY_MS;
  const nowMs = now.getTime();
  const week = isoWeekKey(now);

  const sb = createSupabaseServiceClient();
  const [settlements, games, pendingClaims] = await Promise.all([
    loadAllSettlements(sb, { throwOnError: true }),
    // Strict: if the games or deleted-games read fails, abort the run (the
    // route returns a 500 error) instead of reminding from seed games or
    // about deleted games. forceRefresh: game-store keeps a module-level
    // cache, which would go stale across requests on a warm server instance.
    fetchEffectiveGamesOrThrow(sb, true),
    loadPendingClaimKeys(sb, { throwOnError: true }),
  ]);
  // A game the player has marked "I've paid" (claim pending the admin's
  // confirmation) is treated as settled here, so they aren't nagged about it.
  pendingClaims.forEach((keys, gameId) => {
    const merged = new Set(settlements.get(gameId) ?? []);
    keys.forEach((k) => merged.add(k));
    settlements.set(gameId, merged);
  });
  const ledger = computeLedger(games, settlements);

  // ---- Group ledger rows by account -----------------------------------------
  const userIdsByName = await resolvePlayerUserIds(
    sb,
    Array.from(ledger.values()).map((e) => e.displayName),
  );

  const byUser = new Map<string, UserBalance>();
  const noAccount: string[] = [];
  ledger.forEach((entry, key) => {
    const ids = userIdsByName.get(key) ?? [];
    if (ids.length === 0) {
      // Only worth reporting if they'd actually have been reminded.
      const oldest = oldestOf(datedSessions(entry).filter((s) => s.pence < 0));
      if (
        entry.outstandingPence <= -MIN_REMINDER_PENCE &&
        oldest &&
        nowMs - oldest.ts >= thresholdMs
      ) {
        noAccount.push(entry.displayName);
      }
      return;
    }
    ids.forEach((userId) => {
      const row = byUser.get(userId) ?? {
        userId,
        names: [],
        outstandingPence: 0,
        sessions: [],
      };
      row.names.push(entry.displayName);
      row.outstandingPence += entry.outstandingPence;
      row.sessions.push(...datedSessions(entry));
      byUser.set(userId, row);
    });
  });

  // ---- Decide who's due ---------------------------------------------------------
  type Due = { balance: UserBalance; outcome: ReminderOutcome; title: string };
  const due: Due[] = [];
  let notDueYet = 0;
  const undated: string[] = [];

  byUser.forEach((balance) => {
    // Net balance must be in the admin's favour (negative = owes admin).
    if (balance.outstandingPence > -MIN_REMINDER_PENCE) return;
    const debts = balance.sessions.filter((s) => s.pence < 0);
    const oldest = oldestOf(debts);
    if (!oldest) {
      undated.push(balance.names.join(" / "));
      return;
    }
    if (nowMs - oldest.ts < thresholdMs) {
      notDueYet++;
      return;
    }

    const amount = formatPounds(-balance.outstandingPence);
    const when = formatGameDateShort(oldest.date, oldest.gameId, now);
    const body =
      debts.length === 1
        ? `You owe ${amount} from ${when} — tap to pay.`
        : `You owe ${amount} from ${debts.length} games, oldest ${when} — tap to pay.`;
    const webUrl = `/games/history/${encodeURIComponent(oldest.gameId)}?tab=payments`;
    due.push({
      balance,
      title: "Poker settle-up",
      outcome: {
        player: balance.names.join(" / "),
        amount,
        games: debts.length,
        oldest: oldest.date,
        body,
        webUrl,
      },
    });
  });

  // ---- Send (claim first, so each player gets at most one per week) ----------
  const reminded: ReminderOutcome[] = [];
  const alreadyRemindedThisWeek: string[] = [];
  const noDevice: string[] = [];
  const errors: string[] = [];

  if (dryRun) {
    reminded.push(...due.map((d) => d.outcome));
  } else {
    await Promise.all(
      due.map(async ({ balance, outcome, title }) => {
        const ref = `${balance.userId}:${week}`;
        const claim = await claimPushSend(sb, "settlement-reminder", ref);
        if (claim.status === "duplicate") {
          alreadyRemindedThisWeek.push(outcome.player);
          return;
        }
        if (claim.status === "error") {
          // Without the ledger we can't guarantee once-a-week, so don't send.
          errors.push(`${outcome.player}: couldn't record send: ${claim.error}`);
          return;
        }

        const result = await sendPushToUsers([balance.userId], {
          title,
          body: outcome.body,
          url: "/",
          webUrl: outcome.webUrl,
          type: "money-owed",
        });
        if (result.sent === 0) {
          if (result.errors.length === 0) {
            // No phone app / home-screen subscription for this account.
            noDevice.push(outcome.player);
          } else {
            errors.push(`${outcome.player}: send failed: ${result.errors[0]}`);
          }
          // Nothing delivered — free the slot so a re-run this week can retry.
          const releaseErr = await releasePushSend(sb, "settlement-reminder", ref);
          if (releaseErr) errors.push(`${outcome.player}: release failed: ${releaseErr}`);
          return;
        }
        reminded.push({
          ...outcome,
          sent: result.sent,
          ...(result.errors.length > 0 ? { errors: result.errors } : {}),
        });
      }),
    );
  }

  const webhook = dryRun
    ? { skipped: true, reason: "dry run" }
    : await postWebhookSummary(ledger, nowMs, thresholdMs, reminderAfterDays);

  return {
    ok: errors.length === 0,
    dryRun,
    week,
    thresholdDays: reminderAfterDays,
    reminded,
    alreadyRemindedThisWeek,
    noDevice,
    noAccount,
    undated,
    notDueYet,
    errors,
    webhook,
  };
}

/**
 * Optional extra: the original admin-facing summary, posted to a Discord /
 * Slack-compatible webhook when REMINDER_WEBHOOK_URL is configured.
 */
async function postWebhookSummary(
  ledger: Map<string, LedgerEntry>,
  nowMs: number,
  thresholdMs: number,
  reminderAfterDays: number,
): Promise<Record<string, unknown>> {
  const webhookUrl = process.env.REMINDER_WEBHOOK_URL;
  if (!webhookUrl) {
    return { skipped: true, reason: "REMINDER_WEBHOOK_URL not configured" };
  }
  const maxPlayers = readNonNegative(process.env.REMINDER_MAX_PLAYERS, 20);

  type Owed = { name: string; pence: number; oldestDate: string };
  const debtors: Owed[] = [];
  const creditors: Owed[] = [];
  ledger.forEach((entry) => {
    const oldest = oldestOf(datedSessions(entry));
    if (!oldest || nowMs - oldest.ts < thresholdMs) return;
    const row: Owed = {
      name: entry.displayName,
      pence: Math.abs(entry.outstandingPence),
      oldestDate: oldest.date,
    };
    if (entry.outstandingPence < 0) debtors.push(row);
    else if (entry.outstandingPence > 0) creditors.push(row);
  });
  debtors.sort((a, b) => b.pence - a.pence);
  creditors.sort((a, b) => b.pence - a.pence);

  if (debtors.length === 0 && creditors.length === 0) {
    return { skipped: true, reason: "nothing outstanding past threshold" };
  }

  const lines: string[] = [];
  lines.push(`📒 **Poker settlement reminder** (over ${reminderAfterDays} days unsettled)`);
  if (debtors.length > 0) {
    lines.push("", `**Owe ${ADMIN_PLAYER}:**`);
    for (const d of debtors.slice(0, maxPlayers)) {
      lines.push(`• ${d.name} — ${formatPounds(d.pence)} (since ${d.oldestDate})`);
    }
  }
  if (creditors.length > 0) {
    lines.push("", `**${ADMIN_PLAYER} still owes:**`);
    for (const c of creditors.slice(0, maxPlayers)) {
      lines.push(`• ${c.name} — ${formatPounds(c.pence)} (since ${c.oldestDate})`);
    }
  }

  try {
    // Discord-style payload — Slack accepts the same { content } shape.
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: lines.join("\n") }),
      cache: "no-store",
    });
    if (!res.ok) {
      return { ok: false, status: res.status, reason: `webhook responded ${res.status}` };
    }
    return { ok: true, debtorCount: debtors.length, creditorCount: creditors.length };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

// ?dryRun=1 is a manual diagnostic run (no sends, no recorded sends) — it
// doesn't count as "the job ran" for the cron_runs bookkeeping below, same
// reasoning as poll-housekeeping's dry-run handling.
async function handle(req: NextRequest) {
  const auth = requireCronAuth(req);
  if (auth) return auth;
  const dryRunParam = req.nextUrl.searchParams.get("dryRun");
  const dryRun = dryRunParam === "1" || dryRunParam === "true";
  try {
    const summary = await runReminder({ dryRun, now: new Date() });
    if (!dryRun) {
      const sb = tryCreateServiceClient();
      if (sb) await recordCronRun(sb, JOB_NAME, { ok: true });
    }
    return NextResponse.json(summary);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[settlement-reminders] failed", err);
    if (!dryRun) {
      const sb = tryCreateServiceClient();
      if (sb) await recordCronRun(sb, JOB_NAME, { ok: false, error: message });
      try {
        await alertAdmins("Scheduled job failed", `${JOB_NAME}: ${message}`);
      } catch (alertErr) {
        console.error("[settlement-reminders] admin alert failed", alertErr);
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
