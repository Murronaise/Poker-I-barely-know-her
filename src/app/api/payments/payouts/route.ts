// POST /api/payments/payouts   body: { gameId: string, playerName: string }   (admin)
//
// The host has paid a winner (in PayPal etc. — the app never moves money)
// and taps "Mark paid" on the pay-winners screen. Records the payout the same
// way the "Mark Paid" tick does (a game_settlements row) and pushes the
// winner: "Toby paid you £12.50 for Sat 1 Nov."
//
// Only for a player the host actually owes on that game (positive balance
// in the ledger); 409 otherwise. Already marked → { ok: true, alreadyPaid }.
// Responds with gameFullySettled so the caller can fire the usual
// "Results are in" push.

import { revalidateTag } from "next/cache";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { fetchSavedGame } from "@/lib/games-db";
import { gameActionBlock } from "@/lib/game-guards";
import { recordAuditServer } from "@/lib/audit-log-server";
import { getHistoricalGame } from "@/lib/historical-games";
import { computeLedger } from "@/lib/ledger";
import { ADMIN_PLAYER } from "@/lib/local-store";
import { fetchSettledPlayers } from "@/lib/settlements-db";
import { sendPushToUsers } from "@/lib/push";
import { formatGameDateShort, formatPounds, resolvePlayerUserIds } from "@/lib/push-sends";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(sb, user.email))) return fail(403, "admin only");

  const body = (await req.json().catch(() => null)) as
    | { gameId?: unknown; playerName?: unknown }
    | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  const playerName = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  if (!gameId || gameId.length > 100) return fail(400, "gameId is required");
  if (!playerName || playerName.length > 64) return fail(400, "playerName is required");
  const key = playerName.toLowerCase();

  const game = (await fetchSavedGame(sb, gameId)) ?? getHistoricalGame(gameId);
  if (!game) return fail(404, "Game not found.");
  const blocked = await gameActionBlock(sb, game.id);
  if (blocked) return fail(blocked.status, blocked.error);
  const rosterName = game.players.find((p) => p.name.toLowerCase() === key)?.name;
  if (!rosterName) return fail(404, `${playerName} didn't play in this game.`);

  // Strict read: a failed read must not look like "nobody paid yet".
  let settled: Set<string>;
  try {
    settled = await fetchSettledPlayers(sb, game.id, { throwOnError: true });
  } catch (err) {
    console.error("[payments/payouts] settlements read failed", err);
    return fail(503, "Couldn't check who has been paid. Please try again.");
  }
  if (settled.has(key)) return NextResponse.json({ ok: true, alreadyPaid: true, gameFullySettled: false });

  const owed = computeLedger([game], new Map()).get(key);
  if (!owed || owed.outstandingPence <= 0) {
    return fail(409, `${ADMIN_PLAYER} doesn't owe ${rosterName} anything on this game.`);
  }

  const { error } = await sb.from("game_settlements").insert({
    game_id: game.id,
    player_key: key,
    player_name: rosterName,
    settled_by: user.id,
  });
  if (error && error.code !== "23505") return fail(500, `Couldn't record the payout: ${error.message}`);
  revalidateTag(SHARED_DATA_TAG, { expire: 0 });
  if (!error) {
    await recordAuditServer(sb, user, "settlement", game.id, "mark_paid", {
      player: rosterName,
      playerKey: key,
      amountPence: owed.outstandingPence,
      via: "payout",
    });
  }

  const after = computeLedger([game], new Map([[game.id, new Set([...settled, key])]]));
  const gameFullySettled = after.size === 0;

  // ---- Tell the winner. Best effort. ------------------------------------------
  let pushed = 0;
  try {
    const svc = createSupabaseServiceClient();
    const ids = ((await resolvePlayerUserIds(svc, [rosterName])).get(key) ?? []).filter(
      (id) => id !== user.id,
    );
    if (ids.length > 0) {
      const when = formatGameDateShort(game.date, game.id);
      const result = await sendPushToUsers(ids, {
        title: "You've been paid",
        body: `${ADMIN_PLAYER} paid you ${formatPounds(owed.outstandingPence)} for ${when}. Check your PayPal.`,
        url: "/",
        webUrl: `/games/history/${encodeURIComponent(game.id)}`,
      });
      pushed = result.sent;
      if (result.errors.length > 0) console.warn("[payments/payouts] push errors", result.errors);
    }
  } catch (err) {
    console.warn("[payments/payouts] push failed", err);
  }

  return NextResponse.json({ ok: true, gameFullySettled, pushed });
}
