// Hosts only: what the group decides for itself. Saved by
// /api/admin/group-settings; what each one does is in src/lib/groups/settings.ts.

import BackLink from "@/components/BackLink";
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
    <main className="relative flex-1 bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] px-4 py-5 text-[#FAFAFA] md:min-h-0 md:overflow-auto md:px-6 xl:px-12">
      <div className="mx-auto max-w-xl">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <h1 className="text-3xl font-black leading-none tracking-tight md:text-4xl">Group settings</h1>
        <p className="mt-3 text-base leading-snug text-white/70">
          How your nights normally go. You can still change any night as you start it.
        </p>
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
          <Link href="/admin/group/close" className="mx-auto -mt-16 mb-24 flex min-h-11 w-fit items-center px-4 text-base font-bold text-red-300/90 transition-colors hover:text-red-300">
            Close this group for good
          </Link>
        )}
      </div>
    </main>
  );
}
