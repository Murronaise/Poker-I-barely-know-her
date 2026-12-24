// GET  /api/live/blind-alerts?gameId=…     → { ok, on }
// POST /api/live/blind-alerts { gameId, on } → { ok, on, now: { title, body } }
//
// A player asking to be buzzed when the blinds go up at one game. Only ever for
// the person logged in: the browser can't read or write the table itself.
// `missing: true` means the database change hasn't been made, so hide the switch.

import { NextRequest, NextResponse } from "next/server";
import { BLIND_ALERTS, followBlinds } from "@/lib/blind-alerts";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const fail = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status });
const goodId = (id: unknown): id is string => typeof id === "string" && id.length > 0 && id.length <= 64;

async function whoIsIt(): Promise<string | null> {
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  return data.user?.id ?? null;
}

export async function GET(req: NextRequest) {
  const user = await whoIsIt();
  if (!user) return fail(401, "Log in first.");
  const gameId = req.nextUrl.searchParams.get("gameId");
  if (!goodId(gameId)) return fail(400, "Which game?");
  const { data, error } = await createSupabaseServiceClient().from(BLIND_ALERTS).select("game_id").eq("game_id", gameId).eq("user_id", user).maybeSingle();
  if (error) return NextResponse.json({ ok: false, missing: error.code === "PGRST205" || error.code === "42P01" });
  return NextResponse.json({ ok: true, on: data !== null });
}

export async function POST(req: NextRequest) {
  const user = await whoIsIt();
  if (!user) return fail(401, "Log in first.");
  const body = (await req.json().catch(() => null)) as { gameId?: unknown; on?: unknown } | null;
  if (!goodId(body?.gameId) || typeof body.on !== "boolean") return fail(400, "Which game?");
  try {
    const found = await followBlinds(createSupabaseServiceClient(), body.gameId, user, body.on);
    return found ? NextResponse.json({ ok: true, on: body.on, now: found }) : fail(404, "That game's finished.");
  } catch (err) {
    console.error("[blind-alerts] couldn't save", err);
    return fail(500, "That didn't save. Try again.");
  }
}
