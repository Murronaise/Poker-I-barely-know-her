// POST /api/push/personal-best   body: { gameId: string }
//
// "New personal best" push, sent right after a live game is saved. Any player
// in the game who has an account and whose result that night is a new
// all-time single-night win for them gets:
//
//   New personal best!
//   You won £42.50 tonight, your biggest night ever.
//
// Only a real record counts: a win bigger than anything they did in an
// earlier game (not a tie, not a loss or break-even night, not a first game).
// See src/lib/personal-best.ts.
//
// Called fire-and-forget by the live game's End Game flow once the game is
// safely saved. No UI; players just get the push.
//
// Auth: the caller's cookie session, admin only (same as game-settled).
// Idempotent: one send per game, recorded in push_sends (kind
// "personal-best", ref = game id) before sending. If nothing at all could be
// delivered the record is removed so a retry can go out. Honours the
// "Results" notification preference.
//
// Responses: { ok: true, sent, recipients } or { ok: true, alreadySent: true };
// { ok: false, error } with 4xx/5xx otherwise.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { fetchAliasMapOrThrow } from "@/lib/aliases-db";
import { applyAliasesToGames } from "@/lib/player-aliases";
import { fetchSavedGame } from "@/lib/games-db";
import { gameActionBlock } from "@/lib/game-guards";
import { personalBests } from "@/lib/personal-best";
import { sendPushToUsers } from "@/lib/push";
import {
  claimPushSend,
  formatPounds,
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

  // ---- Load the game and everyone's earlier history ----------------------------
  const saved = await fetchSavedGame(sb, gameId);
  if (!saved) return fail(404, "game not found");
  const blocked = await gameActionBlock(sb, saved.id);
  if (blocked) return fail(blocked.status, blocked.error);

  let records: ReturnType<typeof personalBests>;
  try {
    // Strict reads: a best worked out from part of the history isn't a best.
    // Records are stats: merged names ("Tobby" -> "Toby") count as one player.
    const aliases = await fetchAliasMapOrThrow(sb);
    const [game] = applyAliasesToGames([saved], aliases);
    const others = applyAliasesToGames(
      (await fetchEffectiveGamesOrThrow(sb)).filter((g) => g.id !== saved.id),
      aliases,
    );
    records = personalBests(game, others);
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }
  if (records.length === 0) return NextResponse.json({ ok: true, sent: 0, recipients: 0 });

  // ---- Recipients -------------------------------------------------------------------
  // Alias-merged names resolve to the same accounts as the roster name.
  let userIdsByName: Map<string, string[]>;
  try {
    userIdsByName = await resolvePlayerUserIds(sb, records.map((r) => r.player));
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }
  const alreadyMessaged = new Set<string>();
  const messages: { userIds: string[]; body: string }[] = [];
  for (const r of records) {
    const ids = (userIdsByName.get(r.player.toLowerCase()) ?? []).filter((id) => !alreadyMessaged.has(id));
    if (ids.length === 0) continue;
    ids.forEach((id) => alreadyMessaged.add(id));
    messages.push({
      userIds: ids,
      body: `You won ${formatPounds(r.netPence)} tonight, your biggest night ever.`,
    });
  }
  if (messages.length === 0) return NextResponse.json({ ok: true, sent: 0, recipients: 0 });

  // ---- Claim, then send -----------------------------------------------------------
  const claim = await claimPushSend(sb, "personal-best", saved.id);
  if (claim.status === "duplicate") return NextResponse.json({ ok: true, alreadySent: true });
  if (claim.status === "error") {
    console.error("[push/personal-best] claim failed", claim.error);
    return fail(503, `couldn't record the send: ${claim.error}`);
  }

  const webUrl = `/games/history/${encodeURIComponent(saved.id)}`;
  const results = await Promise.all(
    messages.map((m) =>
      sendPushToUsers(m.userIds, {
        title: "New personal best!",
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
    console.error("[push/personal-best] send failed", errors);
    const releaseErr = await releasePushSend(sb, "personal-best", saved.id);
    return fail(502, `couldn't send: ${errors[0]}`, {
      errors,
      ...(releaseErr ? { releaseError: releaseErr } : {}),
    });
  }

  return NextResponse.json({
    ok: true,
    sent,
    recipients: messages.length,
    ...(errors.length > 0 ? { errors } : {}),
  });
}
