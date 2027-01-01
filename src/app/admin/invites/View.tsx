// Admin-only: send players their own link into the app (5.9). Who's been sent
// one is only readable by the server, so it's worked out here.

import PageFrame from "@/components/groups/PageFrame";
import InviteList, { type Invitee, type Member } from "@/components/admin/InviteList";
import { loadAppPeople } from "@/lib/app-people";
import { inviteNote } from "@/lib/invite-words";
import { inviteState, type InviteRow } from "@/lib/invites";
import { hostPage } from "@/lib/groups/page";
import { drawForGroup } from "@/lib/groups/settings-db";

function noteFor(nights: number, link: InviteRow | null, now: Date): string {
  if (link && inviteState(link, now) === "ready") return inviteNote(link.created_at, link.expires_at, now);
  if (link) return "Their link ran out";
  return nights === 0 ? "Hasn't played yet" : nights === 1 ? "1 night waiting for them" : `${nights} nights waiting for them`;
}

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { user } = await hostPage(groupId, "/admin/invites");

  const now = new Date();
  const people = await loadAppPeople(groupId).catch((err) => {
    console.error("[admin/invites] couldn't load the list", err);
    return null;
  });

  const waiting: Invitee[] = [];
  const others: Invitee[] = [];
  const members: Member[] = [];
  const hosts: string[] = [];
  for (const p of [...(people ?? [])].sort((a, b) => a.name.localeCompare(b.name))) {
    if (p.isAdmin) {
      if (p.userId !== user.id) hosts.push(p.name);
    } else if (p.onApp) members.push({ name: p.name, photo: p.photo });
    else {
      const sent = !!p.link && inviteState(p.link, now) === "ready";
      (p.regular ? waiting : others).push({ name: p.name, photo: p.photo, nights: p.nights, note: noteFor(p.nights, p.link, now), sent });
    }
  }
  waiting.sort((a, b) => b.nights - a.nights);

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="mail"
      title="Invites"
      lead="Send someone their own way in. They tap it once and they're in."
    >
        {!people ? (
          <p className="text-base text-red-300">Couldn&apos;t load the list. Try refreshing the page.</p>
        ) : (
          <InviteList waiting={waiting} others={others} members={members} hosts={hosts} />
        )}
    </PageFrame>
  );
}
