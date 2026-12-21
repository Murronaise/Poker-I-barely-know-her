// POST /api/settlements/mark-paid   body: { gameId: string, playerName: string }
//
// B3 full fix: marking a player "Paid" on a game now stores the amount
// that tick covers, so a later edit to the game's buy-ins/cash-outs can be
// detected (see src/lib/settlement-amount.ts) and shown as "Paid £X, now
// owes £Y more" instead of a tick that silently goes stale.
//
// That amount is computed here, server-side, from the authoritative game
// data (DB row, or the hardcoded seed array for an older game) — never
// trusted from the client. The request body only names which player on
// which game is being marked paid; it carries no amount at all.
//
// Auth: the caller's cookie session, admin only (same check every other
// money-mutating route in this app makes). Idempotent: marking an
// already-settled player paid again is a no-op success, not an error.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { fetchSavedGameOrThrow } from "@/lib/games-db";
import { getHistoricalGame, type HistoricalGame } from "@/lib/historical-games";
import { restateSettlement } from "@/lib/settlements-db";
import { gameActionBlock } from "@/lib/game-guards";
import { computeGameSettlementAmountPence } from "@/lib/settlement-amount";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

/**
 * True when the error means the `settled_amount_pence` column hasn't been
 * added yet (migration not applied) — same 42703 pattern used throughout
 * this app for every other not-yet-applied migration.
 */
function isMissingSettledAmountColumn(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && !!error.message?.includes("settled_amount_pence");
}

export async function POST(req: NextRequest) {
  // ---- Auth ----------------------------------------------------------------
  const userClient = await createSupabaseServerClient();
  const { data: authData } = await userClient.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(userClient, user.email))) return fail(403, "admin only");

  // ---- Input ------------------------------------------------------------------
  const body = (await req.json().catch(() => null)) as
    | { gameId?: unknown; playerName?: unknown }
    | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  const playerName = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  if (!gameId || gameId.length > 100) return fail(400, "gameId is required");
  if (!playerName || playerName.length > 200) return fail(400, "playerName is required");

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }

  const blocked = await gameActionBlock(sb, gameId);
  if (blocked) return fail(blocked.status, blocked.error);

  // ---- Load the authoritative game, same resolution the history page uses ----
  let game: HistoricalGame | null | undefined;
  try {
    game = (await fetchSavedGameOrThrow(sb, gameId)) ?? getHistoricalGame(gameId);
  } catch (err) {
    console.error("[settlements/mark-paid] game read failed", err);
    return fail(503, "Couldn't check that game. Please try again.");
  }
  if (!game) return fail(404, "game not found");

  // ---- The server-trusted amount — never read from the request body ----------
  const playerKey = playerName.toLowerCase();
  const settledAmountPence = computeGameSettlementAmountPence(game, playerName);

  // ---- Who's making the actor name for the audit entry ------------------------
  const { data: profile } = await sb
    .from("users")
    .select("player_name")
    .eq("user_id", user.id)
    .maybeSingle();

  let { error } = await sb.from("game_settlements").insert({
    game_id: gameId,
    player_key: playerKey,
    player_name: playerName,
    settled_by: user.id,
    settled_amount_pence: settledAmountPence,
  });

  if (error && isMissingSettledAmountColumn(error)) {
    // Migration not applied on this environment yet — fall back to writing
    // the tick without the amount, same fail-soft behaviour every other
    // not-yet-applied migration gets in this app. The display simply has
    // nothing to compare against until it's applied.
    ({ error } = await sb.from("game_settlements").insert({
      game_id: gameId,
      player_key: playerKey,
      player_name: playerName,
      settled_by: user.id,
    }));
  }

  if (error?.code === "23505") {
    // Already ticked. Usually a double tap, which changes nothing; but if the
    // game was edited since, this is the host saying the difference is paid.
    const { data: existing, error: readErr } = await sb
      .from("game_settlements")
      .select("settled_amount_pence")
      .eq("game_id", gameId)
      .eq("player_key", playerKey)
      .maybeSingle();
    if (readErr) return fail(503, "Couldn't check that payment. Please try again.");
    const before = (existing as { settled_amount_pence: number | null } | null)?.settled_amount_pence;
    const now = settledAmountPence ?? 0;
    let updated = false;
    if (before != null && before !== now) {
      try {
        updated = await restateSettlement(sb, {
          gameId, playerKey, fromPence: before, toPence: now, userId: user.id,
        });
      } catch (err) {
        console.error("[settlements/mark-paid] update failed", err);
        return fail(500, "Couldn't save that — please try again.");
      }
    }
    if (!updated) return NextResponse.json({ ok: true, settledAmountPence: null, alreadySettled: true });
    error = null;
  }

  if (error) {
    console.error("[settlements/mark-paid] insert failed", error);
    return fail(500, "Couldn't save that — please try again.");
  }

  // Best-effort audit entry — never blocks or fails the tick itself.
  try {
    await sb.from("audit_log").insert({
      actor_id: user.id,
      actor_name: (profile as { player_name?: string } | null)?.player_name ?? null,
      entity_type: "settlement",
      entity_id: gameId,
      action: "mark_paid",
      details: { player: playerName, playerKey, settledAmountPence },
    });
  } catch (err) {
    console.warn("[settlements/mark-paid] audit insert failed", err);
  }

  return NextResponse.json({ ok: true, settledAmountPence });
}
