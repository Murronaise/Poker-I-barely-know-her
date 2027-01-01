// Admin-only: send players their own link into the app (5.9). Who's been sent
// one is only readable by the server, so it's worked out here.

import { Send } from "@/components/icons";
import BackLink from "@/components/BackLink";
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
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(232,201,143,0.07)_0%,_#070909_60%)] text-white p-4 md:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(232,201,143,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(232,201,143,0.05)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:linear-gradient(black,transparent)]"
      />
      <div className="relative mx-auto max-w-2xl">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <header className="mb-6">
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-xl border border-cyan-400/25 bg-cyan-400/10 p-2.5">
              <Send className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-3xl md:text-4xl font-black leading-none tracking-tight">Invites</h1>
          </div>
          <p className="mt-3 text-base text-white/65">Send someone their own way in. They tap it once and they&apos;re in.</p>
        </header>
        {!people ? (
          <p className="text-base text-red-300">Couldn&apos;t load the list. Try refreshing the page.</p>
        ) : (
          <InviteList waiting={waiting} others={others} members={members} hosts={hosts} />
        )}
      </div>
    </main>
  );
}
