// Turning the card over: uses the link up and signs this phone in. Only this
// POST does that. Opening the page never does.

import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { playInvite, returnInvite } from "@/lib/invites";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const FAILED = "That didn't work. Try again in a minute.";

export async function POST(req: NextRequest) {
  // Other sites can't send JSON here without the browser asking us first.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return reply(415, { ok: false, error: FAILED });
  const body = await req.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code : "";

  // Never swap one person's login for another's, e.g. the host trying a link.
  const sb = await createSupabaseServerClient();
  const { data: auth } = await sb.auth.getUser();
  if (auth.user) return reply(409, { ok: false, error: "Someone's already logged in on this phone." });

  try {
    const service = createSupabaseServiceClient();
    const played = await playInvite(service, code, new Date());
    if (!played.ok) return reply(played.status, { ok: false, error: played.error });
    const { error } = await sb.auth.verifyOtp({ type: "magiclink", token_hash: played.tokenHash });
    if (error) {
      await returnInvite(service, played.id);
      throw error;
    }
    // The list of who has an account has just grown.
    if (played.isNew) revalidateTag(SHARED_DATA_TAG, { expire: 0 });
    return reply(200, { ok: true, playerName: played.playerName, isNew: played.isNew });
  } catch (err) {
    console.error("[invites/use] failed", err);
    return reply(500, { ok: false, error: FAILED });
  }
}
