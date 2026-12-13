// PATCH  /api/payments/claims/<id>   body: { action: "confirm" | "reject" }   (admin)
// DELETE /api/payments/claims/<id>                                           (claimant)
//
// Confirm: inserts the game_settlements row (exactly what the admin's
// "Mark Paid" tick does), marks the claim confirmed, and pushes the player
// "Payment confirmed". Responds with gameFullySettled so the caller can fire
// the usual "Results are in" push (/api/push/game-settled, which re-checks).
//
// Reject: marks the claim rejected and lets the player know.
//
// Delete: the claimant withdraws their own pending claim (RLS enforces it).
//
// All writes use the caller's cookie session, so RLS is the real guard.

import { revalidateTag } from "next/cache";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { fetchSavedGame } from "@/lib/games-db";
import { gameActionBlock } from "@/lib/game-guards";
import { recordAuditServer } from "@/lib/audit-log-server";
import { getHistoricalGame } from "@/lib/historical-games";
import { computeLedger } from "@/lib/ledger";
import { ADMIN_PLAYER } from "@/lib/local-store";
import { fetchSettledPlayers } from "@/lib/settlements-db";
import { PAYMENT_CLAIM_COLUMNS, rowToClaim } from "@/lib/payment-claims";
import { sendPushToUsers } from "@/lib/push";
import { formatGameDateShort, formatPounds } from "@/lib/push-sends";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

function validId(id: string): boolean {
  return /^[0-9a-f-]{36}$/i.test(id);
}

export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/payments/claims/[id]">) {
  const { id } = await ctx.params;
  if (!validId(id)) return fail(400, "Bad claim id.");

  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(sb, user.email))) return fail(403, "admin only");

  const body = (await req.json().catch(() => null)) as { action?: unknown } | null;
  const action = body?.action;
  if (action !== "confirm" && action !== "reject") {
    return fail(400, 'action must be "confirm" or "reject"');
  }

  const { data: row, error: readErr } = await sb
    .from("payment_claims")
    .select(PAYMENT_CLAIM_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (readErr) return fail(500, readErr.message);
  if (!row) return fail(404, "Claim not found.");
  const existing = rowToClaim(row as Parameters<typeof rowToClaim>[0]);
  if (existing.status !== "pending") return fail(409, `Claim is already ${existing.status}.`);

  // A deleted game can't be settled any more (rejecting a stray claim is fine).
  if (action === "confirm") {
    const blocked = await gameActionBlock(sb, existing.gameId);
    if (blocked) return fail(blocked.status, blocked.error);

    // Backlog B3 (quick fix): the game may have been edited since this claim
    // was made (e.g. a cash-out typo fixed), changing what this player
    // actually owes. Confirming the stale claimed amount would settle the
    // wrong debt, with no record of the difference — refuse instead of
    // silently trusting a number that no longer matches reality.
    const claimGame = (await fetchSavedGame(sb, existing.gameId)) ?? getHistoricalGame(existing.gameId);
    if (claimGame) {
      const settledSoFar = await fetchSettledPlayers(sb, existing.gameId);
      const ledgerNow = computeLedger([claimGame], new Map([[claimGame.id, settledSoFar]]));
      const entry = ledgerNow.get(existing.playerKey);
      const owedNowPence = entry ? -entry.outstandingPence : 0;
      if (owedNowPence !== existing.amountPence) {
        return fail(
          409,
          `The game was edited since this claim was made — ${existing.playerName} now owes ${formatPounds(owedNowPence)}, not the ${formatPounds(existing.amountPence)} claimed. Reject this claim so they can claim again with the right amount.`,
        );
      }
    }
  }

  // Resolve the claim FIRST (only while it is still pending), then write the
  // tick, so a player withdrawing their claim at the moment of confirming
  // can't leave a tick behind with the confirm reporting "already resolved".
  const { data: updated, error: updErr } = await sb
    .from("payment_claims")
    .update({
      status: action === "confirm" ? "confirmed" : "rejected",
      resolved_at: new Date().toISOString(),
      resolved_by: user.id,
    })
    .eq("id", id)
    .eq("status", "pending")
    .select(PAYMENT_CLAIM_COLUMNS)
    .maybeSingle();
  if (updErr) return fail(500, updErr.message);
  if (!updated) return fail(409, "Claim was already resolved.");
  const claim = rowToClaim(updated as Parameters<typeof rowToClaim>[0]);

  if (action === "confirm") {
    // Same insert as togglePlayerSettledDb. Already ticked by hand → fine.
    const { error: settleErr } = await sb.from("game_settlements").insert({
      game_id: claim.gameId,
      player_key: claim.playerKey,
      player_name: claim.playerName,
      settled_by: user.id,
    });
    if (settleErr && settleErr.code !== "23505") {
      // Put the claim back to pending so the admin can try again.
      const { error: undoErr } = await sb
        .from("payment_claims")
        .update({ status: "pending", resolved_at: null, resolved_by: null })
        .eq("id", id)
        .eq("status", "confirmed");
      if (undoErr) console.error("[payments/claims] couldn't reopen claim", undoErr);
      return fail(500, `Couldn't mark as settled: ${settleErr.message}`);
    }
    revalidateTag(SHARED_DATA_TAG, { expire: 0 });
    await recordAuditServer(sb, user, "settlement", claim.gameId, "mark_paid", {
      player: claim.playerName,
      playerKey: claim.playerKey,
      amountPence: claim.amountPence,
      via: "claim",
      claimId: claim.id,
    });
  }

  // ---- Is the whole game settled now? ---------------------------------------
  const game = (await fetchSavedGame(sb, claim.gameId)) ?? getHistoricalGame(claim.gameId);
  let gameFullySettled = false;
  if (game && action === "confirm") {
    const settled = await fetchSettledPlayers(sb, game.id);
    const before = computeLedger([game], new Map());
    const after = computeLedger([game], new Map([[game.id, settled]]));
    gameFullySettled = before.size > 0 && after.size === 0;
  }

  // ---- Tell the player. Best effort. -----------------------------------------
  if (claim.claimedBy !== user.id) {
    try {
      const when = game ? formatGameDateShort(game.date, game.id) : "your game";
      const amount = formatPounds(claim.amountPence);
      const result = await sendPushToUsers([claim.claimedBy], action === "confirm"
        ? {
            title: "Payment confirmed",
            body: `${ADMIN_PLAYER} got your ${amount} for ${when}. You're square.`,
            url: "/",
            webUrl: `/games/history/${encodeURIComponent(claim.gameId)}`,
          }
        : {
            title: "Payment not confirmed",
            body: `${ADMIN_PLAYER} couldn't match your ${amount} for ${when}. Check with them, then mark it paid again.`,
            url: "/",
            webUrl: `/games/history/${encodeURIComponent(claim.gameId)}`,
          });
      if (result.errors.length > 0) {
        console.warn("[payments/claims] player push errors", result.errors);
      }
    } catch (err) {
      console.warn("[payments/claims] player push failed", err);
    }
  }

  return NextResponse.json({ ok: true, claim, gameFullySettled });
}

export async function DELETE(_req: NextRequest, ctx: RouteContext<"/api/payments/claims/[id]">) {
  const { id } = await ctx.params;
  if (!validId(id)) return fail(400, "Bad claim id.");

  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  if (!authData.user) return fail(401, "unauthorised");

  const { data, error } = await sb
    .from("payment_claims")
    .delete()
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (error) return fail(500, error.message);
  if (!data || data.length === 0) return fail(404, "No pending claim to withdraw.");
  return NextResponse.json({ ok: true });
}
