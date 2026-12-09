// POST /api/tv/link   body: { gameId: string }   (admin)
//
// Signs the no-login TV link for a running game. The host's "TV" sheet calls
// this; the response is the path (with ?k=<token>) and the client prefixes
// its own origin. Admin-only, like the other host routes.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { createTvToken } from "@/lib/tv-token";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(sb, user.email))) return fail(403, "admin only");

  const body = (await req.json().catch(() => null)) as { gameId?: unknown } | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  if (!/^[0-9a-zA-Z_-]{1,64}$/.test(gameId)) return fail(400, "gameId is required");

  let token: string;
  try {
    token = createTvToken(gameId);
  } catch (err) {
    return fail(500, err instanceof Error ? err.message : "could not sign the link");
  }
  return NextResponse.json(
    { ok: true, path: `/games/${encodeURIComponent(gameId)}/tv?k=${token}` },
    { headers: { "Cache-Control": "no-store" } },
  );
}
