// POST /api/admin/old-nights   a night from before the app, typed in by a host.
//
// When everyone's paid up (the usual), the "paid" ticks are saved BEFORE the
// night, so there's never a moment when it looks as if people owe money from
// years ago and a reminder could go out. If the night then doesn't save, the
// ticks come back off.
//
// Sends { ok } or { ok: false, error }. A night already on that date sends
// { ok: false, sameDay: true } until it's asked for again with `sure: true`.

import { NextRequest, NextResponse } from "next/server";
import { isAdminDb } from "@/lib/auth";
import { isGameSaved, saveOldNight } from "@/lib/games-db";
import { gameDateKey } from "@/lib/format";
import { paidTicks, readOldNight } from "@/lib/old-night";
import { plainError } from "@/lib/plain-error";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const fail = (status: number, error: string, extra: object = {}) => NextResponse.json({ ok: false, error, ...extra }, { status });
const DAY = 86_400_000;

export async function POST(req: NextRequest) {
  const host = await createSupabaseServerClient();
  const { data: auth } = await host.auth.getUser();
  if (!auth.user) return fail(401, "Log in first.");
  if (!(await isAdminDb(host, auth.user.email))) return fail(403, "Only a host can add a night.");

  const body = await req.json().catch(() => null);
  const night = readOldNight(body, new Date());
  if ("problem" in night) return fail(400, night.problem);

  const sb = createSupabaseServiceClient();
  const already = await isGameSaved(sb, night.id);
  if (already === null) return fail(503, "Couldn't check your nights. Try again.");
  // Saved the first time, but the answer never got back to the phone.
  if (already) return NextResponse.json({ ok: true });

  if (body.sure !== true) {
    const noon = Date.parse(`${night.date}T12:00:00Z`);
    const { data, error } = await sb.from("games").select("played_at").gte("played_at", new Date(noon - DAY).toISOString()).lte("played_at", new Date(noon + DAY).toISOString());
    if (error) return fail(503, "Couldn't check your nights. Try again.");
    if ((data ?? []).some((g) => gameDateKey(g.played_at as string) === night.date)) return fail(409, "There's already a night on that date.", { sameDay: true });
  }

  const ticks = night.paidUp ? paidTicks(night).map((t) => ({ ...t, game_id: night.id, settled_by: auth.user.id })) : [];
  try {
    if (ticks.length > 0) {
      const { error } = await sb.from("game_settlements").upsert(ticks, { onConflict: "game_id,player_key" });
      if (error) throw error;
    }
    // As the host, not the server: the database checks for itself that they're allowed.
    await saveOldNight(host, night);
  } catch (err) {
    console.error("[old-nights] didn't save", err);
    // Only when it's certain the night isn't there, or its ticks would go missing.
    if (ticks.length > 0 && (await isGameSaved(sb, night.id)) === false) await sb.from("game_settlements").delete().eq("game_id", night.id);
    return fail(500, plainError(err, "That didn't save. Check your signal and try again."));
  }
  return NextResponse.json({ ok: true });
}
