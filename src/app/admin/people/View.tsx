// Hosts and co-hosts: who's here, who's asking to be, and the link that lets
// them in. Each tap is checked again by /api/groups/….

import People from "@/components/groups/People";
import PageFrame from "@/components/groups/PageFrame";
import { askingToJoin } from "@/lib/groups/joining-db";
import { hostPage } from "@/lib/groups/page";
import { peopleIn } from "@/lib/groups/people-db";
import { GROUP_ONE } from "@/lib/groups/service";
import { drawForGroup } from "@/lib/groups/settings-db";
import { SITE_URL } from "@/lib/og";

const ago = (at: string, now: number) => {
  const minutes = Math.floor((now - Date.parse(at)) / 60_000);
  if (minutes < 5) return "just now";
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "an hour ago" : `${hours} hours ago`;
  return hours < 48 ? "yesterday" : `${Math.floor(hours / 24)} days ago`;
};

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { user, role } = await hostPage(groupId, "/admin/people");
  const [{ group, people, join, offered }, asking] = await Promise.all([peopleIn(groupId), askingToJoin(groupId)]);
  const now = new Date().getTime();
  return (
    <PageFrame back={["/admin", "Host tools"]} icon="players" title="People">
      <People
        group={group} site={SITE_URL} join={join} people={people} me={user.id} iHost={role === "host"} offered={offered} ownInvites={groupId === GROUP_ONE}
        asking={asking.map((a) => ({ ...a, when: ago(a.at, now) }))}
      />
    </PageFrame>
  );
}
