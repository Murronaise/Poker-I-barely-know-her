// PATCH /api/admin/feedback   (admin only)
// Body: { id: string, status: "new" | "seen" | "done" }
//
// Moves one feedback message between new / seen / done from the admin inbox.
// The admin check happens here on the server, and the update runs on the
// caller's own cookie session so the row-level security rule (admins only,
// status column only) backs it up.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { isMissingFeedbackTable, validateStatusChange } from "@/lib/feedback";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(sb, user.email))) return fail(403, "admin only");

  const change = validateStatusChange(await req.json().catch(() => null));
  if (!change) return fail(400, "Pick a message and a status (new, seen or done).");

  const { data, error } = await sb
    .from("feedback")
    .update({ status: change.status })
    .eq("id", change.id)
    .select("id");
  if (error) {
    if (isMissingFeedbackTable(error)) return fail(503, "The feedback table isn't set up yet.");
    console.error("[admin/feedback] update failed", error);
    return fail(500, "Couldn't change that. Nothing was changed.");
  }
  if (!data || data.length === 0) return fail(404, "That message no longer exists.");

  return NextResponse.json({ ok: true, status: change.status }, { headers: { "Cache-Control": "no-store" } });
}
