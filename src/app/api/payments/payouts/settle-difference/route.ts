// POST /api/payments/payouts/settle-difference
//   body: { playerName: string, expectedNetPence: number, gameId?: string }   (admin)
//
// B11. A winner the host owes money to may still owe the host from another
// game. "Settle the difference" cancels whole debt-games against the winnings:
// the host pays only the net, and every game involved (the winning game(s) and
// the cancelled debt game(s)) is ticked settled in ONE database insert, so it
// either all happens or none of it does — never a half-recorded state.
//
// Nothing about the amounts is trusted from the request. The route reloads the
// games and settlements, re-runs the same pure rule the screen used
// (src/lib/payout-netting.ts), and refuses with 409 if the net the host saw on
// screen ("expectedNetPence") no longer matches — e.g. a game was edited or
// someone was ticked in another tab. `gameId` (optional) limits the winnings to
// that one game, matching the single-game Pay-winners view.
//
// The app never moves money; the host pays the net in PayPal first.

import { bankerHere } from "@/lib/groups/settings";
import { revalidateTag } from "next/cache";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";
import { NextRequest, NextResponse } from "next/server";
import { requireHost } from "@/lib/groups/who";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { gameActionBlock } from "@/lib/game-guards";
import { recordAuditServer } from "@/lib/audit-log-server";
import { computeLedger, ledgersByBanker, loadAllSettlements } from "@/lib/ledger";
import { bankerOf } from "@/lib/night-money";
import { computeGameSettlementAmountPence } from "@/lib/settlement-amount";
import { planPayoutNetting, type NettingDebt } from "@/lib/payout-netting";
import { whereToLook } from "@/lib/payment-links";
import { sendPushToUsers } from "@/lib/push";
import { formatGameDateShort, formatPounds, resolvePlayerUserIds } from "@/lib/push-sends";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

function isMissingSettledAmountColumn(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && !!error.message?.includes("settled_amount_pence");
}

export async function POST(req: NextRequest) {
  const who = await requireHost();
  if (who.no) return who.no;
  const { sb } = who;
  const user = { id: who.userId };

  const body = (await req.json().catch(() => null)) as
    | { playerName?: unknown; expectedNetPence?: unknown; gameId?: unknown; via?: unknown; banker?: unknown }
    | null;
  const playerName = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  const scopeGameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  const expectedNet = body?.expectedNetPence;
  if (!playerName || playerName.length > 64) return fail(400, "playerName is required");
  if (scopeGameId.length > 100) return fail(400, "gameId is too long");
  if (typeof expectedNet !== "number" || !Number.isInteger(expectedNet) || expectedNet < 0) {
    return fail(400, "expectedNetPence must be a whole number of pence");
  }
  const key = playerName.toLowerCase();

  // ---- Authoritative state. Strict reads: a failed read must never look like
  // "nobody has paid anything" (that would offset debts that are already settled).
  let games, settlements;
  try {
    [games, settlements] = await Promise.all([
      fetchEffectiveGamesOrThrow(sb, true),
      loadAllSettlements(sb, { throwOnError: true }),
    ]);
  } catch (err) {
    console.error("[payments/settle-difference] read failed", err);
    return fail(503, "Couldn't check the current balances. Please try again.");
  }

  // Whose money it is. Debts to somebody else who's held it are left alone.
  const night = scopeGameId ? games.find((g) => g.id === scopeGameId) : undefined;
  const banker = night ? bankerOf(night) : typeof body?.banker === "string" && body.banker.trim() ? body.banker.trim() : bankerHere();
  const entry = ledgersByBanker(games, settlements).find((b) => b.banker.toLowerCase() === banker.toLowerCase())?.ledger.get(key);
  if (!entry) return fail(409, `${banker} and ${playerName} are already square.`);
  const rosterName = entry.displayName;

  const wins = entry.unsettled.filter((u) => u.pence > 0 && (!scopeGameId || u.gameId === scopeGameId));
  if (wins.length === 0) return fail(409, `${banker} doesn't owe ${rosterName} anything here.`);
  const debts: NettingDebt[] = entry.unsettled
    .filter((u) => u.pence < 0)
    .map((u) => ({ gameId: u.gameId, date: u.date, owedPence: -u.pence }));
  const grossPence = wins.reduce((n, w) => n + w.pence, 0);
  const plan = planPayoutNetting(grossPence, debts);

  if (plan.offsets.length === 0) {
    return fail(409, `${rosterName} has nothing to net off against this payout.`);
  }
  if (plan.netPence !== expectedNet) {
    return fail(409, "The amounts have changed since you loaded this page. Refresh and check them again.");
  }

  // ---- Same guard the single-game routes use (deleted games), for every game touched.
  const touched = [...wins.map((w) => w.gameId), ...plan.offsets.map((o) => o.gameId)];
  for (const id of touched) {
    const blocked = await gameActionBlock(sb, id);
    if (blocked) return fail(blocked.status, blocked.error);
  }

  // ---- One insert, all-or-nothing. Signed amounts use the ledger.ts convention
  // (winning game positive, cancelled debt game negative).
  // `signed` is what's being settled now; `covers` is the game's whole result,
  // which is what the tick records (they differ when a game was paid once and
  // then edited, leaving only the difference to settle).
  const gameById = new Map(games.map((g) => [g.id, g]));
  const covers = (id: string) => {
    const g = gameById.get(id);
    return (g && computeGameSettlementAmountPence(g, rosterName)) ?? 0;
  };
  const rows = [
    ...wins.map((w) => ({ game_id: w.gameId, signed: w.pence, covers: covers(w.gameId) })),
    ...plan.offsets.map((o) => ({ game_id: o.gameId, signed: -o.owedPence, covers: covers(o.gameId) })),
  ];
  const reticking = rows.some((r) => settlements.get(r.game_id)?.has(key));
  const base = rows.map((r) => ({
    game_id: r.game_id,
    player_key: key,
    player_name: rosterName,
    settled_by: user.id,
  }));
  const withAmounts = rows.map((r, i) => ({ ...base[i], settled_amount_pence: r.covers }));
  // One statement either way, so it's all or nothing. A plain insert also
  // refuses if any game was ticked meanwhile; only a game that already has a
  // tick (edited since) needs the overwrite.
  let { error } = reticking
    ? await sb
        .from("game_settlements")
        .upsert(
          withAmounts.map((r) => ({ ...r, settled_at: new Date().toISOString() })),
          { onConflict: "game_id,player_key" },
        )
    : await sb.from("game_settlements").insert(withAmounts);
  if (error && isMissingSettledAmountColumn(error)) {
    ({ error } = await sb.from("game_settlements").insert(base));
  }
  if (error) {
    if (error.code === "23505") {
      return fail(409, "One of these games was just marked settled. Refresh and check the amounts again.");
    }
    console.error("[payments/settle-difference] insert failed", error);
    return fail(500, `Couldn't record that: ${error.message}`);
  }
  revalidateTag(SHARED_DATA_TAG, { expire: 0 });

  const dateOf = new Map(games.map((g) => [g.id, formatGameDateShort(g.date, g.id)]));
  for (const r of rows) {
    await recordAuditServer(sb, user, "settlement", r.game_id, "mark_paid", {
      player: rosterName,
      playerKey: key,
      amountPence: r.signed,
      via: "settle_difference",
      netPaidPence: plan.netPence,
    });
  }

  // ---- Which games just became fully settled (so the caller can send the
  // usual "Results are in" push for each, once).
  const after = new Map(settlements);
  rows.forEach((r) => after.set(r.game_id, new Map([...(after.get(r.game_id) ?? []), [key, r.covers] as const])));
  const fullySettledGameIds = Array.from(new Set(rows.map((r) => r.game_id))).filter((id) => {
    const g = gameById.get(id);
    return g ? computeLedger([g], after).size === 0 : false;
  });

  // ---- Tell the winner. Best effort.
  let pushed = 0;
  try {
    const ids = ((await resolvePlayerUserIds(sb, [rosterName])).get(key) ?? []).filter(
      (id) => id !== user.id,
    );
    if (ids.length > 0) {
      const owedOn = plan.offsets.map((o) => dateOf.get(o.gameId) ?? o.date).join(", ");
      const result = await sendPushToUsers(ids, {
        title: plan.netPence > 0 ? "You've been paid" : "You're squared up",
        body:
          plan.netPence > 0
            ? `${banker} paid you ${formatPounds(plan.netPence)}: your ${formatPounds(plan.grossPence)} winnings minus ${formatPounds(plan.offsetPence)} you owed from ${owedOn}.${whereToLook(body?.via)}`
            : `Your ${formatPounds(plan.grossPence)} winnings cancel out what you owed from ${owedOn}. Nothing to pay either way.`,
        url: "/",
        webUrl: "/",
      }, sb);
      pushed = result.sent;
    }
  } catch (err) {
    console.warn("[payments/settle-difference] push failed", err);
  }

  return NextResponse.json({
    ok: true,
    netPence: plan.netPence,
    settledGameIds: rows.map((r) => r.game_id),
    paidGameIds: wins.map((w) => w.gameId),
    offsetGameIds: plan.offsets.map((o) => o.gameId),
    fullySettledGameIds,
    pushed,
  });
}
