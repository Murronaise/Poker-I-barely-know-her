// POST /api/admin/roles   (admin only)
// Body: { userId: string, makeAdmin: boolean }
//
// Grants or revokes the admin flag on another player's account. The caller
// must already be an admin (checked here on the server, not just by hiding the
// page), and can't change their own flag. The write uses the service-role
// client because players have no browser write access to `users.is_admin`.
// Logic and the lock-out guards live in src/lib/admin-roles.ts.

import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { recordAuditServer } from "@/lib/audit-log-server";
import { changeAdminRole, ROLE_GENERIC_FAILURE, validateRoleChange } from "@/lib/admin-roles";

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

  const change = validateRoleChange(await req.json().catch(() => null));
  if (!change) return fail(400, "Pick a player and say whether to make them an admin or remove it.");

  let result;
  try {
    result = await changeAdminRole(createSupabaseServiceClient(), { id: user.id }, change);
  } catch (err) {
    console.error("[admin/roles] change failed", err);
    return fail(500, ROLE_GENERIC_FAILURE);
  }
  if (!result.ok) return fail(result.status, result.error);

  if (!result.unchanged) {
    await recordAuditServer(sb, user, "player", change.userId, change.makeAdmin ? "grant_admin" : "revoke_admin", {
      player_name: result.playerName,
    });
  }

  return NextResponse.json(
    { ok: true, isAdmin: result.isAdmin, playerName: result.playerName, unchanged: result.unchanged },
    { headers: { "Cache-Control": "no-store" } },
  );
}
