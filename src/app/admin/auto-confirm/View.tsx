// Admin-only: tune the auto-confirm rule (how many yes votes lock a night in,
// and how many days ahead the daily job looks) without a code change.

import { drawForGroup } from "@/lib/groups/settings-db";
import { loadAutoConfirmSettingsStatus } from "@/lib/auto-confirm-settings";
import PageFrame from "@/components/groups/PageFrame";
import AutoConfirmSettingsForm from "@/components/admin/AutoConfirmSettingsForm";
import { createGroupClient } from "@/lib/groups/service";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  await hostPage(groupId, "/admin/auto-confirm");

  const { settings, available } = await loadAutoConfirmSettingsStatus(createGroupClient(groupId));

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="lock"
      title="Locking in nights"
      lead="Every morning, any night coming up with enough people in is locked in for you."
    >
        <AutoConfirmSettingsForm initial={settings} canSave={available} />
    </PageFrame>
  );
}
