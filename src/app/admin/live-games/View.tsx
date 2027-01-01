import { drawForGroup } from "@/lib/groups/settings-db";
import PageFrame from "@/components/groups/PageFrame";
import LeftoverLiveGamesManager from "@/components/LeftoverLiveGamesManager";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  await hostPage(groupId, "/admin/live-games");

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="late"
      title="Leftover games"
      lead="Games that were started and never ended. Finish them, or throw away the ones that aren't coming back."
    >
        <LeftoverLiveGamesManager />
    </PageFrame>
  );
}
