// PATCH /api/admin/feedback   (the app's owner only)
// Body: { id: string, status?: "new" | "seen" | "planned" | "in_progress" | "done",
//          publicNote?: string | null }   (at least one of status / publicNote)
//
// Moves one feedback message between statuses and/or edits its public "Coming
// up" note from the admin inbox. Only these two columns can ever change.
// The admin check happens here on the server, and the update runs on the
// caller's own cookie session so the row-level security rule (the owner only,
// status column only) backs it up.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ownsTheApp } from "@/lib/groups/who";
import { isMissingFeedbackTable, validateFeedbackUpdate } from "@/lib/feedback";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await ownsTheApp(user.id))) return fail(403, "admin only");

  const change = validateFeedbackUpdate(await req.json().catch(() => null));
  if (!change) return fail(400, "Pick a message and a status, or write a note of 200 characters or fewer.");

  const patch: { status?: string; public_note?: string | null } = {};
  if (change.status !== undefined) patch.status = change.status;
  if (change.publicNote !== undefined) patch.public_note = change.publicNote;

  const { data, error } = await sb
    .from("feedback")
    .update(patch)
    .eq("id", change.id)
    .select("id");
  if (error) {
    if (isMissingFeedbackTable(error)) return fail(503, "The feedback table isn't set up yet.");
    // 23514 = the new statuses/notes need the CH1 database update first.
    if (error.code === "23514" || error.code === "42703" || error.code === "PGRST204") {
      return fail(503, "That needs the \"Coming up\" database update, which hasn't been applied yet.");
    }
    console.error("[admin/feedback] update failed", error);
    return fail(500, "Couldn't change that. Nothing was changed.");
  }
  if (!data || data.length === 0) return fail(404, "That message no longer exists.");

  return NextResponse.json({ ok: true, status: change.status, publicNote: change.publicNote }, { headers: { "Cache-Control": "no-store" } });
}
