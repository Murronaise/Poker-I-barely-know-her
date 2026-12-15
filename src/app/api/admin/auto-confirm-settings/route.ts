// POST /api/admin/auto-confirm-settings   (admin only)
// Body: { quorum: number, windowDays: number }
//
// Saves how many "yes" votes auto-confirm a night and how many days ahead the
// daily job looks. Admin is checked on the server; the write uses the
// service-role client (the settings table has no browser write access).

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { saveAutoConfirmSettings, validateAutoConfirmSettings } from "@/lib/auto-confirm-settings";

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

  const body = await req.json().catch(() => null);
  const settings = validateAutoConfirmSettings(body);
  if (!settings) return fail(400, "Votes needed must be 2-20 and days ahead 1-30, as whole numbers.");

  try {
    const error = await saveAutoConfirmSettings(createSupabaseServiceClient(), settings);
    if (error) {
      console.error("[admin/auto-confirm-settings] save failed", error);
      return fail(500, "Couldn't save — the settings table may not be set up yet.");
    }
  } catch (err) {
    console.error("[admin/auto-confirm-settings] save failed", err);
    return fail(500, "Couldn't save the settings.");
  }
  return NextResponse.json({ ok: true, settings }, { headers: { "Cache-Control": "no-store" } });
}
