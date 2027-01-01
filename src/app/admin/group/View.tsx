// Hosts only: what the group decides for itself. Saved by
// /api/admin/group-settings; what each one does is in src/lib/groups/settings.ts.

import PageFrame from "@/components/groups/PageFrame";
import GroupSettingsForm from "@/components/admin/GroupSettingsForm";
import { loadAutoConfirmSettingsStatus } from "@/lib/auto-confirm-settings";
import Link from "@/lib/groups/nav";
import { hostPage } from "@/lib/groups/page";
import { createGroupClient, GROUP_ONE } from "@/lib/groups/service";
import { drawForGroup, groupToEdit } from "@/lib/groups/settings-db";
import { getSharedData } from "@/lib/shared-data";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { role } = await hostPage(groupId, "/admin/group");
  const sb = createGroupClient(groupId);
  const [group, lockIn, avatarMap] = await Promise.all([
    groupToEdit(sb, groupId),
    loadAutoConfirmSettingsStatus(sb),
    getSharedData(groupId).then((d) => d.avatarMap, () => ({}) as Record<string, string>),
  ]);
  const { settings } = group;

  return (
    <PageFrame back={["/admin", "Host tools"]} icon="fix" title="Group settings" lead="How your nights normally go. You can still change any night as you start it.">
        <GroupSettingsForm
          now={{
            name: group.name,
            venue: settings.venue,
            banker: group.bankerId,
            foodPayer: group.foodPayerId,
            currency: settings.currency,
            buyIn: settings.buyIn,
            smallBlind: settings.smallBlind,
            bigBlind: settings.bigBlind,
            days: settings.days,
            weeks: settings.weeks,
            holidays: settings.holidays,
            open: group.open,
            colour: group.look.colour,
            emblem: group.look.emblem,
          }}
          members={group.members.map((m) => ({ id: m.id, name: m.display_name, avatarUrl: avatarMap[m.display_name] }))}
          lockIn={lockIn.settings}
          canOpen={groupId !== GROUP_ONE && role === "host"}
        />
        {groupId !== GROUP_ONE && role === "host" && !group.closes && (
          <Link href="/admin/group/close" className="mx-auto -mt-16 mb-24 flex min-h-11 w-fit items-center px-4 text-[17px] font-semibold text-red-400">
            Close this group for good
          </Link>
        )}
    </PageFrame>
  );
}
