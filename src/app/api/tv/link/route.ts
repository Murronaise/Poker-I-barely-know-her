// POST /api/tv/link   body: { gameId: string }   (admin)
//
// Signs the no-login TV link for a running game. The host's "TV" sheet calls
// this; the response is the path (with ?k=<token>) and the client prefixes
// its own origin. Admin-only, like the other host routes.

import { NextRequest, NextResponse } from "next/server";
import { requireHost } from "@/lib/groups/who";
import { createTvToken } from "@/lib/tv-token";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const who = await requireHost();
  if (who.no) return who.no;

  const body = (await req.json().catch(() => null)) as { gameId?: unknown } | null;
  const gameId = typeof body?.gameId === "string" ? body.gameId.trim() : "";
  if (!/^[0-9a-zA-Z_-]{1,64}$/.test(gameId)) return fail(400, "gameId is required");

  // The link works for anyone who has it, so it's only made for this group's own table.
  const { data: table, error } = await who.sb.from("live_games").select("id").eq("id", gameId).maybeSingle();
  if (error) return fail(503, "Couldn't check that table. Try again.");
  if (!table) return fail(404, "That table isn't running.");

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
