// POST /api/players/tagline   (signed in)
// Body: { name: string, tagline: string | null }
//
// Sets one player's tagline (the short line under their name). A player may
// set their own; an admin may set anyone's. Checked here on the server before
// anything is written, and the write runs with the signed-in user's own
// session, so the database's players policies apply too (defence in depth).
// An empty tagline clears it.

import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { changeCard } from "@/lib/groups/member-card";
import { GROUP_ONE } from "@/lib/groups/service";
import { requireMember } from "@/lib/groups/who";
import { escapeIlike } from "@/lib/sql-escape";
import { checkTagline } from "@/lib/player-tagline";
import { SHARED_DATA_TAG } from "@/lib/shared-data-tag";

export const dynamic = "force-dynamic";

const MAX_NAME_LENGTH = 80;

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const who = await requireMember("Log in to set a tagline.");
  if (who.no) return who.no;

  const body = (await req.json().catch(() => null)) as { name?: unknown; tagline?: unknown } | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > MAX_NAME_LENGTH) return fail(400, "Pick a player.");

  const check = checkTagline(body?.tagline);
  if (!check.ok) return fail(400, check.error);

  // Who may edit: a host (any player), or somebody their own. Same rule as the
  // database policy, checked first for a clear error message.
  if (!who.isHost && who.name.toLowerCase() !== name.toLowerCase()) return fail(403, "You can only set your own tagline.");

  if (who.group.id !== GROUP_ONE) {
    const saved = await changeCard(who, name, { tagline: check.value });
    if (!saved.ok) return fail(saved.status, saved.error);
    revalidateTag(SHARED_DATA_TAG, { expire: 0 });
    return NextResponse.json({ ok: true, tagline: check.value }, { headers: { "Cache-Control": "no-store" } });
  }
  const sb = await createSupabaseServerClient();

  // Find the stored spelling of the name (the roster may differ in case) so we
  // update that row instead of creating a near-duplicate.
  const { data: existing, error: lookupError } = await sb
    .from("players")
    .select("name")
    .ilike("name", escapeIlike(name))
    .limit(1)
    .maybeSingle();
  if (lookupError) {
    if (lookupError.code === "42703") return fail(503, "Taglines aren't switched on yet.");
    console.error("[players/tagline] lookup failed", lookupError);
    return fail(500, "Couldn't save the tagline.");
  }

  const write = existing
    ? sb.from("players").update({ tagline: check.value }).eq("name", existing.name)
    : sb.from("players").insert({ name, tagline: check.value });
  const { error } = await write;

  if (error) {
    // 42703 = the tagline column doesn't exist yet (migration not applied).
    if (error.code === "42703") return fail(503, "Taglines aren't switched on yet.");
    // 42501 = the database refused (not allowed to edit this player).
    if (error.code === "42501") return fail(403, "You can only set your own tagline.");
    // 23514 = a check constraint (the length rule) refused the value.
    if (error.code === "23514") return fail(400, check.value ? "Keep it to 40 characters or fewer." : "Couldn't save that.");
    console.error("[players/tagline] save failed", error);
    return fail(500, "Couldn't save the tagline.");
  }

  revalidateTag(SHARED_DATA_TAG, { expire: 0 });
  return NextResponse.json({ ok: true, tagline: check.value }, { headers: { "Cache-Control": "no-store" } });
}
