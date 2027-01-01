import { drawForGroup } from "@/lib/groups/settings-db";
import { getSharedData } from "@/lib/shared-data";
import GamesClient from "./GamesClient";

export default async function GamesIndexPage({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { games, pointsNights, avatarMap, aliasPairs, settlements } = await getSharedData(groupId);
  return <GamesClient initialGames={games} pointsNights={pointsNights} avatarMap={avatarMap} aliasPairs={aliasPairs} settlementPairs={settlements} />;
}
