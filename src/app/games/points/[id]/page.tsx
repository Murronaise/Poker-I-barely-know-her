import type { Metadata } from "next";
import { formatGameDate } from "@/lib/format";
import { GROUP_ONE } from "@/lib/groups/service";
import { placings } from "@/lib/points-night";
import { wonWords } from "@/lib/winner-words";
import View, { loadNight } from "./View";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const night = await loadNight(GROUP_ONE, (await params).id).catch(() => null);
  if (!night) return { title: "Points night" };
  const top = placings(night.players, night.startingChips).filter((r) => r.place === 1).map((r) => r.name);
  const title = `${formatGameDate(new Date(night.playedAt), { weekday: true })}: ${wonWords(top)}`;
  return {
    title: "Points night",
    openGraph: { title, description: `A points night with ${night.players.length} players.`, type: "website", siteName: "Poker Tracker" },
  };
}

export default function Page(props: Omit<Parameters<typeof View>[0], "groupId">) {
  return <View {...props} groupId={GROUP_ONE} />;
}
