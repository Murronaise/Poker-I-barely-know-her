// POST /api/payments/claims   body: { gameId: string, playerName?: string }
//
// "I've paid": the signed-in player records a pending payment claim for what
// they owe the admin on a game. The amount is worked out here from the game
// (same maths as the history page / ledger), never taken from the client.
// The admin(s) get a push: "Sam says they've paid £12.50 for Sat 1 Nov".
//
// The insert runs with the caller's own session, so the RLS policy on
// payment_claims is the real guard (own name or alias only, pending only,
// not already settled). Push recipients are looked up with the service
// client.
//
// Responses: { ok: true, claim } · { ok: false, error } with 4xx/5xx
// (409 when there's nothing owed or a claim is already pending).

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdmin } from "@/lib/auth";
import { fetchSavedGame } from "@/lib/games-db";
import { gameActionBlock } from "@/lib/game-guards";
import { getHistoricalGame } from "@/lib/historical-games";
import { computeLedger } from "@/lib/ledger";
import { fetchSettledPlayers } from "@/lib/settlements-db";
import {
  accountPlayerKeys,
  PAYMENT_CLAIM_COLUMNS,
  rowToClaim,
} from "@/lib/payment-claims";
import { sendPushToUsers } from "@/lib/push";
import { formatGameDateShort, formatPounds } from "@/lib/push-sends";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "Sign in to mark a payment.");

  const body = (await req.json().catch(() => null)) as
    | { gameId?: unknown; playerName?: unknown }
    | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  if (!gameId || gameId.length > 100) return fail(400, "gameId is required");
  const wantedKey =
    typeof body?.playerName === "string" && body.playerName.trim()
      ? body.playerName.trim().toLowerCase()
      : null;

  const game = (await fetchSavedGame(sb, gameId)) ?? getHistoricalGame(gameId);
  if (!game) return fail(404, "Game not found.");
  const blocked = await gameActionBlock(sb, game.id);
  if (blocked) return fail(blocked.status, blocked.error);

  const { keys } = await accountPlayerKeys(sb, user.id);
  if (keys.length === 0) return fail(403, "Your account isn't linked to a player name yet.");

  // What's still open on this game for this account's roster name(s)?
  const settled = await fetchSettledPlayers(sb, game.id);
  const ledger = computeLedger([game], new Map([[game.id, settled]]));
  const owing = keys
    .filter((k) => (wantedKey ? k === wantedKey : true))
    .map((k) => ({ key: k, entry: ledger.get(k) }))
    .filter((x): x is { key: string; entry: NonNullable<typeof x.entry> } =>
      Boolean(x.entry && x.entry.outstandingPence < 0),
    );
  if (owing.length === 0) return fail(409, "Nothing owed on this game.");
  const { key, entry } = owing[0];
  const amountPence = -entry.outstandingPence;

  const { data, error } = await sb
    .from("payment_claims")
    .insert({
      game_id: game.id,
      player_key: key,
      player_name: entry.displayName,
      amount_pence: amountPence,
      claimed_by: user.id,
    })
    .select(PAYMENT_CLAIM_COLUMNS)
    .single();
  if (error || !data) {
    if (error?.code === "23505") return fail(409, "You've already marked this as paid.");
    if (error?.code === "42P01" || error?.code === "PGRST205") {
      return fail(503, "Payment claims aren't set up yet (migration not applied).");
    }
    if (error?.code === "42501") return fail(403, "You can only mark your own payments.");
    return fail(500, error?.message ?? "Couldn't save your payment.");
  }
  const claim = rowToClaim(data as Parameters<typeof rowToClaim>[0]);

  // ---- Tell the admin(s). Best effort: the claim stands even if this fails.
  try {
    const svc = createSupabaseServiceClient();
    // users.email is editable by the player themselves, so never decide
    // "admin" from it. Use the is_admin flag, plus the hard-coded admin's
    // auth account (auth emails are verified, unlike the users row).
    const { data: adminRows, error: adminErr } = await svc
      .from("users")
      .select("user_id")
      .eq("is_admin", true);
    if (adminErr) throw adminErr;
    const adminIdSet = new Set(((adminRows ?? []) as { user_id: string }[]).map((u) => u.user_id));
    try {
      const { data: authUsers } = await svc.auth.admin.listUsers({ perPage: 1000 });
      authUsers?.users.forEach((u) => {
        if (isAdmin(u.email)) adminIdSet.add(u.id);
      });
    } catch (err) {
      console.warn("[payments/claims] couldn't look up the hard-coded admin account", err);
    }
    const adminIds = Array.from(adminIdSet).filter((id) => id !== user.id);
    if (adminIds.length > 0) {
      const when = formatGameDateShort(game.date, game.id);
      const result = await sendPushToUsers(adminIds, {
        title: "Payment to confirm",
        body: `${entry.displayName} says they've paid ${formatPounds(amountPence)} for ${when}. Tap to confirm.`,
        url: "/",
        webUrl: "/admin",
      });
      if (result.errors.length > 0) {
        console.warn("[payments/claims] admin push errors", result.errors);
      }
    }
  } catch (err) {
    console.warn("[payments/claims] admin push failed", err);
  }

  return NextResponse.json({ ok: true, claim });
}
