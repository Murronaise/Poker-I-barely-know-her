// POST /api/push/game-settled   body: { gameId: string }
//
// "Results are in" push, sent once a game is fully settled (every player
// with a balance has been ticked off as paid on /games/history/<id>).
// Each player in the game who has an account gets their own result:
//
//   Results are in
//   You finished +£12.50 on Sat 1 Nov. Tap for the full breakdown.
//
// Called fire-and-forget by HistoryActions when the game's "Settled" badge
// lights up. The admin who triggered it is not notified.
//
// Auth: the caller's cookie session (createSupabaseServerClient), admin only.
// Idempotent: one send per game, recorded in push_sends (kind
// "game-settled", ref = game id) before sending. If nothing at all could be
// delivered the record is removed so a later settle can retry.
//
// Responses: { ok: true, sent, recipients, ... } or { ok: true,
// alreadySent: true }; { ok: false, error } with 4xx/5xx otherwise
// (409 when the game isn't fully settled yet).

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { fetchEffectiveGamesOrThrow, compareGamesNewestFirst } from "@/lib/game-store";
import { fetchAliasMapOrThrow } from "@/lib/aliases-db";
import { applyAliasesToGames, canonicalisePlayerName } from "@/lib/player-aliases";
import { newlyEarned } from "@/lib/achievements";
import { fetchSavedGameOrThrow } from "@/lib/games-db";
import { gameActionBlock } from "@/lib/game-guards";
import { getHistoricalGame, type HistoricalGame } from "@/lib/historical-games";
import { computeLedger } from "@/lib/ledger";
import { fetchSettledPlayers } from "@/lib/settlements-db";
import { sendPushToUsers } from "@/lib/push";
import {
  claimPushSend,
  formatGameDateShort,
  formatSignedPounds,
  releasePushSend,
  resolvePlayerUserIds,
} from "@/lib/push-sends";

export const dynamic = "force-dynamic";

function fail(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...extra }, { status });
}

export async function POST(req: NextRequest) {
  // ---- Auth --------------------------------------------------------------------
  const userClient = await createSupabaseServerClient();
  const { data: authData } = await userClient.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(userClient, user.email))) return fail(403, "admin only");

  // ---- Input -------------------------------------------------------------------
  const body = (await req.json().catch(() => null)) as { gameId?: unknown } | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  if (!gameId || gameId.length > 100) return fail(400, "gameId is required");

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }

  // ---- Load the game (DB copy first, like the history page) ---------------------
  let game: HistoricalGame | null | undefined;
  let settledKeys: Map<string, number | null>;
  try {
    game = (await fetchSavedGameOrThrow(sb, gameId)) ?? getHistoricalGame(gameId);
    settledKeys = await fetchSettledPlayers(sb, gameId, { throwOnError: true });
  } catch (err) {
    console.error("[push/game-settled] read failed", err);
    return fail(503, "couldn't check that game, try again");
  }
  if (!game) return fail(404, "game not found");
  const blocked = await gameActionBlock(sb, game.id);
  if (blocked) return fail(blocked.status, blocked.error);

  // ---- Is it really settled? ----------------------------------------------------
  // Same rule as the history page's "Settled" badge: every non-admin player
  // with a non-zero balance has been ticked off. computeLedger already
  // applies exactly that filter, so: something to settle before ticks,
  // nothing left after.
  const toSettle = computeLedger([game], new Map());
  if (toSettle.size === 0) return fail(409, "nothing to settle in this game");
  const outstanding = computeLedger([game], new Map([[game.id, settledKeys]]));
  if (outstanding.size > 0) {
    return fail(409, "game is not fully settled", {
      outstanding: Array.from(outstanding.values()).map((e) => e.displayName),
    });
  }

  // ---- Recipients -------------------------------------------------------------------
  let userIdsByName: Map<string, string[]>;
  try {
    userIdsByName = await resolvePlayerUserIds(
      sb,
      game.players.map((p) => p.name),
    );
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }

  const when = formatGameDateShort(game.date, game.id);
  const webUrl = `/games/history/${encodeURIComponent(game.id)}`;
  const messages: { player: string; userIds: string[]; body: string }[] = [];
  const unmatched: string[] = [];
  const alreadyMessaged = new Set<string>();
  for (const p of game.players) {
    const ids = (userIdsByName.get(p.name.toLowerCase()) ?? []).filter(
      (id) => id !== user.id && !alreadyMessaged.has(id),
    );
    if (ids.length === 0) {
      if ((userIdsByName.get(p.name.toLowerCase()) ?? []).length === 0) unmatched.push(p.name);
      continue;
    }
    ids.forEach((id) => alreadyMessaged.add(id));
    const netPence = Math.round((p.cashOut - p.buyIn) * 100);
    messages.push({
      player: p.name,
      userIds: ids,
      body: `You finished ${formatSignedPounds(netPence)} on ${when}. Tap for the full breakdown.`,
    });
  }

  if (messages.length === 0) {
    return NextResponse.json({ ok: true, sent: 0, recipients: 0, unmatched });
  }

  // ---- Claim, then send -----------------------------------------------------------
  const claim = await claimPushSend(sb, "game-settled", game.id);
  if (claim.status === "duplicate") {
    return NextResponse.json({ ok: true, alreadySent: true });
  }
  if (claim.status === "error") {
    console.error("[push/game-settled] claim failed", claim.error);
    return fail(503, `couldn't record the send: ${claim.error}`);
  }

  const results = await Promise.all(
    messages.map((m) =>
      sendPushToUsers(m.userIds, {
        title: "Results are in",
        body: m.body,
        url: "/",
        webUrl,
        type: "results",
      }),
    ),
  );
  const sent = results.reduce((n, r) => n + r.sent, 0);
  const errors = results.flatMap((r) => r.errors);

  if (sent === 0 && errors.length > 0) {
    console.error("[push/game-settled] send failed", errors);
    const releaseErr = await releasePushSend(sb, "game-settled", game.id);
    return fail(502, `couldn't send: ${errors[0]}`, {
      errors,
      ...(releaseErr ? { releaseError: releaseErr } : {}),
    });
  }

  // ---- Achievement unlocks (separate push, own ledger row) -----------------------
  // Best effort: never fails the settle response. Honours the "results"
  // notification preference via sendPushToUsers.
  let achievementPushes = 0;
  try {
    // Badges are stats: merged names ("Tobby" -> "Toby") count as one player.
    // `messages` is keyed by the name as written in this game, so both sides
    // are canonicalised before matching a badge to the people to notify.
    const aliases = await fetchAliasMapOrThrow(sb);
    const canon = (n: string) => canonicalisePlayerName(n, aliases).toLowerCase();
    const [statGame] = applyAliasesToGames([game], aliases);
    const all = applyAliasesToGames(
      (await fetchEffectiveGamesOrThrow(sb)).filter((g) => g.id !== game.id),
      aliases,
    );
    const upToHere = [statGame, ...all.filter((g) => compareGamesNewestFirst(g, statGame) > 0)];
    const unlocks = newlyEarned(upToHere.slice(1), upToHere);
    if (unlocks.length > 0) {
      const achClaim = await claimPushSend(sb, "achievement-unlocked", game.id);
      if (achClaim.status === "claimed") {
        const byPlayer = new Map<string, string[]>();
        for (const u of unlocks) {
          const list = byPlayer.get(canon(u.player)) ?? [];
          list.push(u.achievement.name);
          byPlayer.set(canon(u.player), list);
        }
        const achResults = await Promise.all(
          messages.flatMap((m) => {
            const names = byPlayer.get(canon(m.player));
            if (!names) return [];
            return [
              sendPushToUsers(m.userIds, {
                title: names.length === 1 ? "You've got a new badge" : "You've got new badges",
                body: `${names.join(", ")} (${when}). Tap to see the game.`,
                url: "/",
                webUrl,
                type: "results",
              }),
            ];
          }),
        );
        achievementPushes = achResults.reduce((n, r) => n + r.sent, 0);
        if (achievementPushes === 0 && achResults.some((r) => r.errors.length > 0)) {
          await releasePushSend(sb, "achievement-unlocked", game.id);
        }
      }
    }
  } catch (err) {
    console.error("[push/game-settled] achievement push failed", err);
  }

  return NextResponse.json({
    ok: true,
    sent,
    achievementPushes,
    recipients: messages.length,
    unmatched,
    ...(errors.length > 0 ? { errors } : {}),
  });
}
