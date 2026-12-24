// GET /api/account/export
//
// Self-service "Download my data" (roadmap Q3). Streams a CSV of the
// CALLER's own game history and payment status — the player-scoped version
// of the admin "Export everything" backup (src/app/api/admin/export).
//
// Scoping: the player is worked out only from the caller's own session
// cookie (`auth.getUser()`) and their own `users` row — nothing in the
// request (no id, no name, no query string) is read, so there is no way to
// ask for another player's data, even with a hand-crafted request.
//
// Reads use the caller's own session client, not the service role, so RLS
// applies too. The builder itself is in src/lib/my-data-export.ts.

import { NextResponse } from "next/server";
import { requireMember } from "@/lib/groups/who";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { accountPlayerKeys } from "@/lib/account-roster-keys";
import { fetchEffectiveGamesOrThrow } from "@/lib/game-store";
import { fetchPointsNights } from "@/lib/points-nights-db";
import { buildMyDataCsv, fetchMyPaymentRecords, myDataFileName } from "@/lib/my-data-export";

export const dynamic = "force-dynamic";

const TRY_AGAIN = "Couldn't build your data right now. Try again in a minute.";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET() {
  const who = await requireMember();
  if (who.no) return who.no;
  // By their own login, for the group whose page they asked on.
  const sb = await createSupabaseServerClient(who.group.id);

  // Roster names this account answers to (player name + admin-set aliases).
  // Empty when the account isn't linked to a player — nothing to export.
  let acct: Awaited<ReturnType<typeof accountPlayerKeys>>;
  try {
    acct = await accountPlayerKeys(sb, who.userId);
  } catch (err) {
    console.error("[account/export] names failed", err);
    return fail(500, TRY_AGAIN);
  }
  if (!acct.playerName || acct.keys.length === 0) {
    return fail(404, "Your account isn't linked to a player yet, so there's no game history to download.");
  }

  let csv: string;
  try {
    const [games, payments, pointsNights] = await Promise.all([
      fetchEffectiveGamesOrThrow(sb),
      fetchMyPaymentRecords(sb, acct.keys),
      fetchPointsNights(sb),
    ]);
    csv = buildMyDataCsv({ games, keys: acct.keys, payments, pointsNights });
  } catch (err) {
    console.error("[account/export] build failed", err);
    return fail(500, TRY_AGAIN);
  }

  // A byte-order mark lets Excel read the £ signs correctly.
  return new NextResponse("﻿" + csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${myDataFileName()}"`,
      "Cache-Control": "no-store",
    },
  });
}
