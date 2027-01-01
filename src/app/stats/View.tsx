import { drawForGroup } from "@/lib/groups/settings-db";
import { PLAIN } from "@/components/groups/GroupCard";
import PageFrame from "@/components/groups/PageFrame";
import Link from "@/lib/groups/nav";
import StatsClient from "./StatsClient";
import { getSharedData } from "@/lib/shared-data";

/** Apart, because a page mustn't read the clock while it's being drawn. */
const madeAt = () => Date.now();

export default async function StatsPage({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { games, aliasPairs, avatarMap } = await getSharedData(groupId);
  // A new group's first look: every figure on the page is about a night.
  if (games.length === 0) {
    return (
      <PageFrame back={["/", "Home"]} title="Stats" lead="Nothing to add up yet. Play your first night and it all fills in here.">
        <Link href="/games" className={`${PLAIN} mt-6`}>Go to Games</Link>
      </PageFrame>
    );
  }
  return <StatsClient initialGames={games} aliasPairs={aliasPairs} avatarMap={avatarMap} today={madeAt()} />;
}
