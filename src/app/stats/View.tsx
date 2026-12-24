import StatsClient from "./StatsClient";
import { getSharedData } from "@/lib/shared-data";

export default async function StatsPage({ groupId }: { groupId: string }) {
  const { games, aliasPairs } = await getSharedData(groupId);
  return <StatsClient initialGames={games} aliasPairs={aliasPairs} />;
}
