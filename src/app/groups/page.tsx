import type { Metadata } from "next";
import GroupList from "@/components/groups/GroupList";
import { groupsOf, whoIsAsking } from "@/lib/groups/joining-db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your groups | Poker Tracker", robots: { index: false, follow: false } };

export default async function GroupsPage() {
  const me = await whoIsAsking();
  return <GroupList groups={me ? await groupsOf(me.userId) : []} />;
}
