// Admin-only: choose who else can host. Lists every account with its role and
// lets an admin make another player an admin (or take it away again).

import { redirect } from "next/navigation";
import { UserCog } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAdminDb } from "@/lib/auth";
import { unusedLogins } from "@/lib/unused-logins";
import BackLink from "@/components/BackLink";
import AdminRolesList, { type RoleRow } from "@/components/admin/AdminRolesList";

export const dynamic = "force-dynamic";

export default async function AdminRolesPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || !(await isAdminDb(sb, user.email))) redirect("/");

  const [{ data, error }, unused] = await Promise.all([
    sb.from("user_directory").select("user_id, player_name, is_admin, created_at"),
    unusedLogins(createSupabaseServiceClient()),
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
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-xs font-bold uppercase tracking-wider text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
            Admin · Access control
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-cyan-400/10 border-cyan-400/25">
              <UserCog className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">Co-hosts</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Choose who else can run the game. Admins can start and edit games, pay winners and use every tool on the Admin page.
          </p>
        </header>
        {error ? (
          <p className="text-sm text-red-400">Couldn&apos;t load the player list. Try refreshing.</p>
        ) : (
          <AdminRolesList initial={rows} currentUserId={user.id} />
        )}
      </div>
    </main>
  );
}
