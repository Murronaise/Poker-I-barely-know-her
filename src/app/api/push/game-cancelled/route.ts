// POST /api/push/game-cancelled   body: { optionId: string, notify?: boolean }
//
// Admin undoes an already-confirmed date on the year-round calendar poll
// (/games/poll, long-press an already-confirmed day → "Cancel this game
// night"). Inverse of /api/push/game-confirmed: clears the push_sends
// "game-confirmed" row for that date (and, if a one-off weekend poll
// independently confirmed the same date, flips its status back too), and
// optionally sends a short "Game's off" push to the same people confirming
// would have notified.
//
// The cancel-and-notify core lives in src/lib/game-confirm.ts (cancelDate),
// the inverse of confirmDate used by this route's sibling and the daily
// poll-housekeeping cron.
//
// Auth: the caller's cookie session (createSupabaseServerClient), admin only.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { cancelDate } from "@/lib/game-confirm";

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
  const body = (await req.json().catch(() => null)) as
    | { optionId?: unknown; notify?: unknown }
    | null;
  const optionId = typeof body?.optionId === "string" ? body.optionId.trim() : "";
  if (!optionId || optionId.length > 100) return fail(400, "optionId is required");
  const notify = body?.notify === true;

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : String(err));
  }

  const result = await cancelDate(sb, optionId, { actorUserId: user.id, notify });
  if (!result.ok) return fail(result.status, result.error);
  revalidateTag(NEXT_GAME_TAG, { expire: 0 });
  return NextResponse.json(result);
}
