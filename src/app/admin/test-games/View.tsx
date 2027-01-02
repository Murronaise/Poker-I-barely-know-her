import { drawForGroup } from "@/lib/groups/settings-db";
import PageFrame from "@/components/groups/PageFrame";
import TestGamesManager from "@/components/TestGamesManager";
import PreGameCheck from "@/components/admin/PreGameCheck";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  await hostPage(groupId, "/admin/test-games");

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="flask"
      title="Test games"
      lead="Games started with &quot;Test game&quot; ticked, or called a test at the end. They never count towards anything."
    >
        <PreGameCheck />

        <TestGamesManager />
    </PageFrame>
  );
}
