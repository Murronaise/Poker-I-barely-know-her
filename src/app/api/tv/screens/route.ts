// Share to TV, the host's end. Hosts only, checked here as in api/tv/link.
//
// GET             the connected TVs, and what they're showing
// POST   {cards}  connect the TV holding those five
// DELETE {id}     forget a TV

import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminDb } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { parseTvCode } from "@/lib/tv-code";
import { connectTv, forgetTv, isMissingTable, listTvs, takeTry } from "@/lib/tv-screens";
import { whatToShow } from "@/lib/tv-show";
import type { HostConnected, HostTvError, HostTvs, TvShow } from "@/lib/tv-types";

export const dynamic = "force-dynamic";

const reply = (status: number, body: HostTvs | HostConnected | HostTvError | { ok: true }) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status: number, error: string) => reply(status, { ok: false, error });

const FAILED = "That didn't work. Try again in a minute.";
const NO_TV = "No TV's holding those five.";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Runs `work` for a logged-in host, and turns anything that breaks into words. */
async function asHost(work: (service: SupabaseClient, userId: string, now: Date) => Promise<NextResponse>) {
  try {
    const sb = await createSupabaseServerClient();
    const { data } = await sb.auth.getUser();
    if (!data.user) return fail(401, "Log in first.");
    if (!(await isAdminDb(sb, data.user.email))) return fail(403, "Only a host can put the game on the TV.");
    return await work(createSupabaseServiceClient(), data.user.id, new Date());
  } catch (err) {
    console.error("[tv/screens] failed", err);
    return isMissingTable(err) ? fail(503, "The TV isn't set up yet.") : fail(500, FAILED);
  }
}

/** What the TVs have on. Not knowing doesn't stop one being connected. */
async function showing(sb: SupabaseClient, now: Date): Promise<TvShow | null> {
  try {
    return await whatToShow(sb, now);
  } catch (err) {
    console.error("[tv/screens] couldn't work out what's showing", err);
    return null;
  }
}

/** Other sites can't send JSON here without the browser asking us first. */
const isJson = (req: NextRequest) => !!req.headers.get("content-type")?.startsWith("application/json");

export async function GET() {
  return asHost(async (sb, _userId, now) => reply(200, { ok: true, tvs: await listTvs(sb, now), showing: await showing(sb, now) }));
}

export async function POST(req: NextRequest) {
  return asHost(async (sb, userId, now) => {
    if (!isJson(req)) return fail(415, FAILED);
    const body = await req.json().catch(() => null);
    const code = parseTvCode(body?.cards);
    // Not five different cards, so no TV could have them: nothing's guessed.
    if (!code) return fail(404, NO_TV);

    const go = await takeTry(sb, userId, now);
    if (go === "limited") return fail(429, "Too many tries. Give it ten minutes.");
    if (go === "unknown") return fail(503, FAILED);
    let tv;
    try {
      tv = await connectTv(sb, { code, userId, now });
    } catch (err) {
      await go.handBack(); // it broke, so it wasn't a wrong guess
      throw err;
    }
    if (!tv) return fail(404, NO_TV);
    await go.handBack();
    return reply(200, { ok: true, tv, showing: await showing(sb, now) });
  });
}

export async function DELETE(req: NextRequest) {
  return asHost(async (sb, _userId, now) => {
    if (!isJson(req)) return fail(415, FAILED);
    const body = await req.json().catch(() => null);
    const id = body?.id;
    if (typeof id !== "string" || !UUID.test(id)) return fail(400, FAILED);
    await forgetTv(sb, id, now);
    return reply(200, { ok: true });
  });
}
