// GET /api/tv/<gameId>?k=<token>
//
// Read-only feed for the TV page (/games/<id>/tv?k=...). The TV has no login,
// so access is the HMAC key the host's link carries (src/lib/tv-token.ts).
// With a valid key we read the live_games row with the service-role client
// (server-side only) and return a trimmed copy of the state: just what the
// TV shows, without food spend, chip counts or seating.
//
//   200 { status: "live", row: { id, updatedAtMs, state } }
//   200 { status: "ended" | "missing" }
//   400 bad id   401 missing / invalid key   500 server misconfigured

import { loadGroupSettings } from "@/lib/groups/settings-db";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { verifyTvToken } from "@/lib/tv-token";
import { parseScheduleState } from "@/lib/blind-schedule";
import { parsePoints } from "@/lib/points-night";
import { isPointsNightSaved } from "@/lib/points-nights-db";
import { parseTableLook } from "@/lib/table-looks";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function validId(id: string): boolean {
  return /^[0-9a-zA-Z_-]{1,64}$/.test(id);
}

type RawSnapshot = {
  v?: number;
  meta?: { venue?: unknown };
  players?: { name?: unknown; avatar_url?: unknown; buyIn?: unknown; cashOut?: unknown; guest?: unknown }[];
  events?: unknown;
  timer?: unknown;
  blinds?: unknown;
  schedule?: unknown;
  look?: unknown;
  points?: unknown;
};

export async function GET(req: NextRequest, ctx: RouteContext<"/api/tv/[id]">) {
  const { id } = await ctx.params;
  if (!validId(id)) return json({ error: "bad game id" }, 400);

  let allowed = false;
  try {
    allowed = verifyTvToken(id, req.nextUrl.searchParams.get("k"));
  } catch (err) {
    console.error("[tv] token check failed:", err);
    return json({ error: "TV links are not configured on the server" }, 500);
  }
  if (!allowed) return json({ error: "invalid or missing key" }, 401);

  let sb: ReturnType<typeof createSupabaseServiceClient>;
  try {
    sb = createSupabaseServiceClient();
  } catch (err) {
    console.error("[tv] no service client:", err);
    return json({ error: "server misconfigured" }, 500);
  }

  const { data, error } = await sb
    .from("live_games")
    .select("id, updated_at, state, group_id")
    .eq("id", id)
    .maybeSingle<{ id: string; updated_at: string; state: RawSnapshot | null; group_id: string }>();
  if (error) return json({ error: "could not load the game" }, 500);

  if (!data || !data.state || !Array.isArray(data.state.players) || !data.state.timer || !data.state.blinds) {
    const { data: done } = await sb.from("games").select("id").eq("id", id).maybeSingle();
    return json({ status: done || (await isPointsNightSaved(sb, id)) ? "ended" : "missing" });
  }

  const s = data.state;
  const ms = Date.parse(data.updated_at);
  const updatedAtMs = Number.isFinite(ms) ? ms : 0;
  const venue = typeof s.meta?.venue === "string" ? s.meta.venue : undefined;
  const schedule = parseScheduleState(s.schedule);
  const look = parseTableLook(s.look);
  const points = parsePoints(s.points);
  const state = {
    v: 3,
    updatedAt: updatedAtMs,
    meta: venue ? { venue } : {},
    players: (s.players ?? []).map((p) => ({
      name: String(p.name ?? ""),
      avatar_url: typeof p.avatar_url === "string" ? p.avatar_url : undefined,
      buyIn: Number(p.buyIn) || 0,
      foodSpend: 0,
      cashOut: typeof p.cashOut === "number" ? p.cashOut : null,
      ...(p.guest === true ? { guest: true } : {}),
    })),
    events: Array.isArray(s.events) ? s.events : [],
    timer: s.timer,
    blinds: s.blinds,
    ...(schedule ? { schedule } : {}),
    ...(look ? { look } : {}),
    ...(points ? { points } : {}),
  };
  // Nobody's logged in on a TV, so it's told which money that night's in.
  // The game matters more than its sign.
  const currency = await loadGroupSettings(data.group_id).then((g) => g.currency, () => undefined);
  return json({ status: "live", currency, row: { id: data.id, updatedAtMs, state } });
}
