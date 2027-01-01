import { Suspense } from "react";
import BackLink from "@/components/BackLink";
import { HostHome, HostHomeWaiting } from "@/components/admin/HostHome";
import { hostPage } from "@/lib/groups/page";
import { GROUP_ONE } from "@/lib/groups/service";
import { drawForGroup } from "@/lib/groups/settings-db";
import { ownsTheApp } from "@/lib/groups/who";

// Every host-only page is reached from here, a few to a box: see boxes() in HostHome.
export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { sb, user } = await hostPage(groupId, "/admin");
  // A few of them are about the whole app, so only its owner sees those.
  const owner = groupId === GROUP_ONE && (await ownsTheApp(user.id));

  return (
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-auto">
      <div className="mx-auto w-full max-w-[520px] pb-12 pt-3">
        <BackLink fallbackHref="/" fallbackLabel="Home" className="mx-5 mb-2" />
        <Suspense fallback={<HostHomeWaiting owner={owner} />}>
          <HostHome sb={sb} groupId={groupId} owner={owner} />
        </Suspense>
      </div>
    </main>
  );
}
