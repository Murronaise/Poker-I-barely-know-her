// POST /api/push/payment-reminder   body: { gameId: string, dryRun?: boolean, force?: boolean }
//
// Admin "Remind unpaid" on a game's Payments tab: a push to the players who
// LOST that game and haven't paid yet, i.e. a net amount owed to the host
// (same figure as the ledger / Payments tab), not ticked off in
// game_settlements, and with no pending "I've paid" claim. The host is never
// included. Names are mapped to accounts with resolvePlayerUserIds and only
// accounts with a push subscription are kept.
//
// Response: { ok, recipients, unpaid, notReachable: string[], sent?, recentlySentAt }
// (notReachable = unpaid players with no app/push, for chasing on WhatsApp.)
//
// dryRun returns the numbers without sending or recording anything.
// Rate limit: one send per game per 12 hours (push_sends kind
// "payment-reminder", ref "<gameId>:<12h bucket>"); 409 unless force:true.
//
// Auth: the caller's cookie session, admin only.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { fetchSavedGame } from "@/lib/games-db";
import { gameActionBlock } from "@/lib/game-guards";
import { getHistoricalGame } from "@/lib/historical-games";
import { fetchSettledPlayers } from "@/lib/settlements-db";
import { loadPendingClaimKeys } from "@/lib/payment-claims";
import { sendPushToUsers } from "@/lib/push";
import {
  claimPushSend,
  formatGameDateShort,
  reachablePushUserIds,
  releasePushSend,
  resolvePlayerUserIds,
} from "@/lib/push-sends";
import {
  PAYMENT_REMINDER_COOLDOWN_MS,
  PAYMENT_REMINDER_TITLE,
  paymentReminderBody,
  paymentReminderRef,
  paymentReminderRefLike,
  paymentReminderUrl,
  selectPaymentReminderRecipients,
} from "@/lib/payment-reminder";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  const userClient = await createSupabaseServerClient();
  const { data: authData } = await userClient.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(userClient, user.email))) return fail(403, "admin only");

  const body = (await req.json().catch(() => null)) as
    | { gameId?: unknown; dryRun?: unknown; force?: unknown }
    | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  if (!gameId || gameId.length > 100) return fail(400, "gameId is required");
  const dryRun = body?.dryRun === true;
  const force = body?.force === true;

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }

  const game = (await fetchSavedGame(sb, gameId)) ?? getHistoricalGame(gameId);
  if (!game) return fail(404, "Game not found.");
  const blocked = await gameActionBlock(sb, game.id);
  if (blocked) return fail(blocked.status, blocked.error);

  // ---- Who is unpaid, and who can we reach? ---------------------------------------
  let selection: ReturnType<typeof selectPaymentReminderRecipients>;
  try {
    const [settledKeys, pendingByGame, reachable] = await Promise.all([
      // Throwing variants: a failed read must not look like "nobody paid".
      fetchSettledPlayers(sb, game.id, { throwOnError: true }),
      loadPendingClaimKeys(sb, { throwOnError: true }),
      reachablePushUserIds(sb),
    ]);
    const userIdsByName = await resolvePlayerUserIds(
      sb,
      game.players.map((p) => p.name),
    );
    selection = selectPaymentReminderRecipients({
      game,
      settledKeys,
      pendingClaimKeys: pendingByGame.get(game.id) ?? new Set<string>(),
      userIdsByName,
      reachableUserIds: new Set(reachable),
    });
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }
  const { unpaidNames, notReachable, recipientUserIds } = selection;
  const counts = {
    recipients: recipientUserIds.length,
    unpaid: unpaidNames.length,
    notReachable,
  };

  // ---- Last send for this game (rate limit) --------------------------------------
  const { data: lastRows, error: lastErr } = await sb
    .from("push_sends")
    .select("sent_at")
    .eq("kind", "payment-reminder")
    .like("ref", paymentReminderRefLike(game.id))
    .gte("sent_at", new Date(Date.now() - PAYMENT_REMINDER_COOLDOWN_MS).toISOString())
    .order("sent_at", { ascending: false })
    .limit(1);
  if (lastErr) return fail(500, `last send check: ${lastErr.message}`);
  const recentlySentAt = (lastRows?.[0] as { sent_at: string } | undefined)?.sent_at ?? null;

  if (dryRun) {
    return NextResponse.json({ ok: true, dryRun: true, ...counts, recentlySentAt });
  }

  if (recentlySentAt && !force) {
    return NextResponse.json(
      {
        ok: false,
        error: "A payment reminder for this game already went out in the last 12 hours. Send again anyway?",
        recentlySentAt,
        canForce: true,
        ...counts,
      },
      { status: 409 },
    );
  }

  if (recipientUserIds.length === 0) {
    return NextResponse.json({ ok: true, ...counts, sent: 0, recentlySentAt });
  }

  // Claim before sending. The bucket ref is free unless a send already went
  // out in this 12h bucket; a forced re-send then takes its own timestamped row.
  const now = new Date();
  const bucketRef = paymentReminderRef(game.id, now);
  const stampedRef = `${bucketRef}:${now.getTime()}`;
  let ref = recentlySentAt ? stampedRef : bucketRef;
  let claim = await claimPushSend(sb, "payment-reminder", ref);
  if (claim.status === "duplicate" && force && ref === bucketRef) {
    // Raced another send into the bucket: forced, so take a row of our own.
    ref = stampedRef;
    claim = await claimPushSend(sb, "payment-reminder", ref);
  }
  if (claim.status === "duplicate") {
    // Someone else's send landed first (double-tap / second admin). Same
    // answer as the rate limit so the UI can offer "send again anyway".
    return NextResponse.json(
      {
        ok: false,
        error: "A payment reminder for this game already went out in the last 12 hours. Send again anyway?",
        recentlySentAt: now.toISOString(),
        canForce: true,
        ...counts,
      },
      { status: 409 },
    );
  }
  if (claim.status !== "claimed") return fail(503, claim.error);

  const result = await sendPushToUsers(recipientUserIds, {
    title: PAYMENT_REMINDER_TITLE,
    body: paymentReminderBody(formatGameDateShort(game.date, game.id, now)),
    url: "/",
    webUrl: paymentReminderUrl(game.id),
    type: "money-owed",
  });
  if (result.errors.length > 0) console.error("[push/payment-reminder] send errors", result.errors);
  // Nothing delivered at all: free the guard so the admin can retry.
  if (result.sent === 0 && result.errors.length > 0) await releasePushSend(sb, "payment-reminder", ref);

  return NextResponse.json({
    ok: true,
    ...counts,
    sent: result.sent,
    ...(result.errors.length > 0 ? { errors: result.errors } : {}),
  });
}
