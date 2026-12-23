// POST /api/push/game-confirmed   body: { optionId: string }
//
// Admin locks in a date on the year-round calendar poll (/games/poll, long-
// press a day → "Confirm this date"). Records the confirmation and notifies
// everyone who said yes plus everyone else with notifications on (except
// anyone who said no). The admin who confirms is not notified.
//
// The confirm-and-notify core lives in src/lib/game-confirm.ts (confirmDate),
// shared with the daily poll-housekeeping cron, which auto-confirms calendar
// dates within 7 days that reach the minimum number of players.
//
// The confirmation itself is the push_sends row (kind "game-confirmed",
// ref = the YYYY-MM-DD date). It doubles as the idempotency key (confirming
// the same date twice sends nothing) and is what the calendar page and the
// game-weekend reminder (src/lib/rsvp-reminders.ts) read to know a date is
// locked in. It stays even if every send fails: the date is still confirmed.
//
// Auth: the caller's cookie session (createSupabaseServerClient), admin only.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { confirmDate } from "@/lib/game-confirm";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  // ---- Auth --------------------------------------------------------------------
  const userClient = await createSupabaseServerClient();
  const { data: authData } = await userClient.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(userClient, user.email))) return fail(403, "admin only");

  // ---- Input -------------------------------------------------------------------
  const body = (await req.json().catch(() => null)) as { optionId?: unknown } | null;
  const optionId = typeof body?.optionId === "string" ? body.optionId.trim() : "";
  if (!optionId || optionId.length > 100) return fail(400, "optionId is required");

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }

  const result = await confirmDate(sb, optionId, { actorUserId: user.id });
  if (!result.ok) return fail(result.status, result.error);
  revalidateTag(NEXT_GAME_TAG, { expire: 0 });
  return NextResponse.json(result);
}
