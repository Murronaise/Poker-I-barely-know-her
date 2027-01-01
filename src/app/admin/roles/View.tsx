// Admin-only: choose who else can host. Lists every account with its role and
// lets an admin make another player an admin (or take it away again).

import { drawForGroup } from "@/lib/groups/settings-db";
import { loginsNeverUsed } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import PageFrame from "@/components/groups/PageFrame";
import AdminRolesList, { type RoleRow } from "@/components/admin/AdminRolesList";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { sb, user } = await hostPage(groupId, "/admin/roles");

  const [{ data, error }, unused, { avatarMap }] = await Promise.all([
    sb.from("user_directory").select("user_id, player_name, is_admin, created_at"),
    loginsNeverUsed(),
    getSharedData(groupId),
  ]);

  const rows: RoleRow[] = (data ?? []).map((r: { user_id: string; player_name: string; is_admin: boolean | null; created_at: string | null }) => ({
    userId: r.user_id,
    playerName: r.player_name,
    isAdmin: r.is_admin === true,
    joined: r.created_at,
  // Someone who's never been in can't host yet, and a link won't let a host in.
  })).filter((r) => r.isAdmin || !unused.has(r.userId));

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="shield"
      title="Co-hosts"
      lead="Choose who else can run the game. A host can start and edit games, pay winners and use everything in Host tools."
    >
        {error ? (
          <p className="text-sm text-red-400">Couldn&apos;t load the player list. Try refreshing.</p>
        ) : (
          <AdminRolesList initial={rows} photos={avatarMap} currentUserId={user.id} />
        )}
    </PageFrame>
  );
}
