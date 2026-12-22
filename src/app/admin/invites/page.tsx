// Admin-only: send players their own link into the app (5.9). Who's been sent
// one is only readable by the server, so it's worked out here.

import { redirect } from "next/navigation";
import { Send } from "lucide-react";
import BackLink from "@/components/BackLink";
import InviteList, { type Invitee, type Member } from "@/components/admin/InviteList";
import { isAdminDb } from "@/lib/auth";
import { inviteNote } from "@/lib/invite-words";
import { inviteState, unusedInvites, type InviteRow } from "@/lib/invites";
import { aliasMapFromPairs, canonicalisePlayerName } from "@/lib/player-aliases";
import { getSharedData } from "@/lib/shared-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { nightsPlayed } from "@/lib/welcome-story";

export const dynamic = "force-dynamic";

function noteFor(nights: number, link: InviteRow | undefined, now: Date): string {
  if (link && inviteState(link, now) === "ready") return inviteNote(link.created_at, link.expires_at, now);
  if (link) return "Their link ran out";
  return nights === 0 ? "Hasn't played yet" : nights === 1 ? "1 night waiting for them" : `${nights} nights waiting for them`;
}

export default async function AdminInvitesPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || !(await isAdminDb(sb, user.email))) redirect("/");

  const now = new Date();
  const [{ statGames, avatarMap, aliasPairs, allPlayerNames }, accounts, links] = await Promise.all([
    getSharedData(),
    sb.from("user_directory").select("user_id, player_name, is_admin"),
    unusedInvites(createSupabaseServiceClient()).catch((err) => {
      console.error("[admin/invites] couldn't read the links", err);
      return null;
    }),
  ]);

  const photos = new Map(Object.entries(avatarMap).map(([name, url]) => [name.toLowerCase(), url]));
  const photo = (name: string) => photos.get(name.toLowerCase()) ?? null;
  const people = (accounts.data ?? []) as { user_id: string; player_name: string; is_admin: boolean | null }[];
  const hasAccount = new Set(people.map((p) => p.player_name.toLowerCase()));

  // Everyone on the roster or in the results, under one spelling each, plus
  // anyone new who's been sent a link.
  const aliases = aliasMapFromPairs(aliasPairs);
  const names = new Map<string, string>();
  for (const name of [...allPlayerNames.map((n) => canonicalisePlayerName(n, aliases)), ...[...(links?.values() ?? [])].map((l) => l.player_name)]) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  const waiting: Invitee[] = [];
  const others: Invitee[] = [];
  [...names.entries()]
    .filter(([key]) => !hasAccount.has(key))
    .map(([key, name]) => ({ name, nights: nightsPlayed(statGames, name).length, link: links?.get(key) }))
    .sort((a, b) => b.nights - a.nights || a.name.localeCompare(b.name))
    .forEach(({ name, nights, link }) => {
      const sent = !!link && inviteState(link, now) === "ready";
      (nights > 0 || link ? waiting : others).push({ name, photo: photo(name), note: noteFor(nights, link, now), sent });
    });

  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  const members: Member[] = people.filter((p) => !p.is_admin).map((p) => ({ name: p.player_name, photo: photo(p.player_name) })).sort(byName);
  const hosts = people.filter((p) => p.is_admin && p.user_id !== user.id).map((p) => p.player_name).sort();

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_#0E1117_60%)] text-white p-4 md:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:linear-gradient(black,transparent)]"
      />
      <div className="relative mx-auto max-w-2xl">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <header className="mb-6">
          <div className="flex items-center gap-3">
            <div className="shrink-0 rounded-xl border border-cyan-400/25 bg-cyan-400/10 p-2.5">
              <Send className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-3xl md:text-4xl font-black uppercase leading-none tracking-tight">Invites</h1>
          </div>
          <p className="mt-3 text-base text-white/65">Send someone their own way in. They tap it once and they&apos;re in.</p>
        </header>
        {accounts.error || !links ? (
          <p className="text-base text-red-300">Couldn&apos;t load the list. Try refreshing the page.</p>
        ) : (
          <InviteList waiting={waiting} others={others} members={members} hosts={hosts} />
        )}
      </div>
    </main>
  );
}
