// GET /api/admin/export   (admin only)
//
// Backlog A4: "Export everything" — downloads a single ZIP with one CSV per
// backed-up table (games, game_players, players, users, game_settlements,
// polls, poll_options, rsvps). See src/lib/export-everything.ts for what's
// in it and why. This is the same export the weekly backup cron runs
// (src/app/api/cron/weekly-backup) — this route just streams it to the
// browser instead of uploading it to Storage.
//
// Admin-only, checked on the server (not just hidden in the UI) — same
// pattern as the other admin routes (see src/app/api/tv/link/route.ts).

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { buildBackupZip, backupFileName } from "@/lib/export-everything";

export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(_req: NextRequest) {
  const sb = await createSupabaseServerClient();
  const { data: authData } = await sb.auth.getUser();
  const user = authData.user;
  if (!user) return fail(401, "unauthorised");
  if (!(await isAdminDb(sb, user.email))) return fail(403, "admin only");

  let zip: Buffer;
  try {
    // Service-role client — the export needs every row regardless of RLS
    // (e.g. other players' settlement rows), not just what this admin's own
    // session could see.
    zip = await buildBackupZip(createSupabaseServiceClient());
  } catch (err) {
    console.error("[admin/export] build failed", err);
    return fail(500, err instanceof Error ? err.message : "export failed");
  }

  return new NextResponse(new Uint8Array(zip), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${backupFileName()}"`,
      "Cache-Control": "no-store",
    },
  });
}
