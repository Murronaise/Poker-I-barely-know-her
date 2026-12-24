// Admin-only: choose who else can host. Lists every account with its role and
// lets an admin make another player an admin (or take it away again).

import { redirect } from "next/navigation";
import { UserCog } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { unusedLogins } from "@/lib/unused-logins";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import BackLink from "@/components/BackLink";
import AdminRolesList, { type RoleRow } from "@/components/admin/AdminRolesList";

export const dynamic = "force-dynamic";

export default async function AdminRolesPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || !(await isAdminDb(sb, user.email))) redirect(user ? "/" : "/login?message=login-required&next=/admin/roles");

  const [{ data, error }, unused, { avatarMap }] = await Promise.all([
    sb.from("user_directory").select("user_id, player_name, is_admin, created_at"),
    unusedLogins(createSupabaseServiceClient()),
    getSharedData(GROUP_ONE),
  ]);

  const rows: RoleRow[] = (data ?? []).map((r: { user_id: string; player_name: string; is_admin: boolean | null; created_at: string | null }) => ({
    userId: r.user_id,
    playerName: r.player_name,
    isAdmin: r.is_admin === true,
    joined: r.created_at,
  // Someone who's never been in can't host yet, and a link won't let a host in.
  })).filter((r) => r.isAdmin || !unused.has(r.userId));

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-2xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <header className="mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-cyan-400/10 border-cyan-400/25">
              <UserCog className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none">Co-hosts</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Choose who else can run the game. A host can start and edit games, pay winners and use everything in Admin tools.
          </p>
        </header>
        {error ? (
          <p className="text-sm text-red-400">Couldn&apos;t load the player list. Try refreshing.</p>
        ) : (
          <AdminRolesList initial={rows} photos={avatarMap} currentUserId={user.id} />
        )}
      </div>
    </main>
  );
}
