// Admin-only: choose who else can host. Lists every account with its role and
// lets an admin make another player an admin (or take it away again).

import { redirect } from "next/navigation";
import { UserCog } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import BackLink from "@/components/BackLink";
import AdminRolesList, { type RoleRow } from "@/components/admin/AdminRolesList";

export const dynamic = "force-dynamic";

export default async function AdminRolesPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || !(await isAdminDb(sb, user.email))) redirect("/");

  const { data, error } = await sb
    .from("user_directory")
    .select("user_id, player_name, is_admin, created_at");

  const rows: RoleRow[] = (data ?? []).map((r: { user_id: string; player_name: string; is_admin: boolean | null; created_at: string | null }) => ({
    userId: r.user_id,
    playerName: r.player_name,
    isAdmin: r.is_admin === true,
    joined: r.created_at,
  }));

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/25">
            <UserCog className="text-cyan-400" size={22} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight uppercase leading-none">Co-hosts</h1>
            <p className="text-white/50 text-base mt-2">
              Choose who else can run the game. Admins can start and edit games, pay winners and use every tool on the Admin page.
            </p>
          </div>
        </div>
        {error ? (
          <p className="text-sm text-red-400">Couldn&apos;t load the player list. Try refreshing.</p>
        ) : (
          <AdminRolesList initial={rows} currentUserId={user.id} />
        )}
      </div>
    </main>
  );
}
