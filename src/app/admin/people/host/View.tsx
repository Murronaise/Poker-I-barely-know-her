// The host only: asking somebody else to take over. Nothing changes until they say yes.

import NewHost from "@/components/groups/NewHost";
import PageFrame from "@/components/groups/PageFrame";
import { redirect } from "next/navigation";
import { hostPage, pageIn } from "@/lib/groups/page";
import { peopleIn } from "@/lib/groups/people-db";
import { drawForGroup } from "@/lib/groups/settings-db";

export default async function View({ groupId }: { groupId: string }) {
  const { banker } = await drawForGroup(groupId);
  const { user, role } = await hostPage(groupId, "/admin/people/host");
  if (role !== "host") redirect(await pageIn(groupId, "/admin/people"));
  const { people } = await peopleIn(groupId);
  const others = people.filter((p) => p.joined && p.userId !== user.id);
  const mine = people.find((p) => p.userId === user.id)?.name;
  return (
    <PageFrame back={["/admin/people", "People"]} title="Who's the new host?" lead="They'll run the group. You'll be a co-host until you leave.">
      {others.length > 0
        ? <NewHost people={others} banker={banker} iHoldTheMoney={mine === banker} />
        : <p className="mt-6 text-base leading-snug text-white/75">Nobody else has joined yet. Send them the group&apos;s link from People, then come back.</p>}
    </PageFrame>
  );
}
