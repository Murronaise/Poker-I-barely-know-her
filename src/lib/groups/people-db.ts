// Everyone in one group, for its hosts' pages.
//
// SERVER ONLY.

import { getSharedData } from "../shared-data";
import type { Person } from "@/components/groups/People";
import { lookOf } from "./look";
import { createGroupClient, GROUP_ONE, loginsNeverUsed } from "./service";

const RANK = { host: 0, cohost: 1, player: 2 };
const day = (iso: string) => {
  const year = (d: Date) => d.toLocaleDateString("en-GB", { year: "numeric", timeZone: "Europe/London" });
  const at = new Date(iso);
  return at.toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London", ...(year(at) !== year(new Date()) && { year: "numeric" as const }) });
};

export async function peopleIn(groupId: string) {
  const sb = createGroupClient(groupId);
  const [group, members, avatars, unused] = await Promise.all([
    sb.from("groups").select("name, colour, emblem, join_code, next_host, closes_at").eq("id", groupId).single(),
    sb.from("group_members").select("id, user_id, display_name, role, joined_at").is("left_at", null).order("display_name"),
    getSharedData(groupId).then((d) => d.avatarMap, () => ({}) as Record<string, string>),
    // Toby's made logins for people who've never opened the app.
    groupId === GROUP_ONE ? loginsNeverUsed() : new Set<string>(),
  ]);
  const wrong = group.error ?? members.error;
  if (wrong) throw wrong;
  const people: Person[] = members.data!.map((m) => ({
    id: m.id, userId: m.user_id, name: m.display_name, role: m.role, avatarUrl: avatars[m.display_name],
    joined: m.user_id && !unused.has(m.user_id) ? day(m.joined_at) : null,
  }));
  people.sort((a, b) => RANK[a.role] - RANK[b.role] || Number(!a.joined) - Number(!b.joined));
  return {
    group: { name: group.data!.name as string, ...lookOf(group.data!) },
    join: group.data!.join_code as string,
    offered: people.find((p) => p.id === group.data!.next_host)?.name ?? null,
    closes: group.data!.closes_at as string | null,
    people,
  };
}
