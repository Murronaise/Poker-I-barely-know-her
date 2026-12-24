import { getSharedData } from "@/lib/shared-data";
import GamesClient from "./GamesClient";

export default async function GamesIndexPage({ groupId }: { groupId: string }) {
  const { games, pointsNights, avatarMap, settlements } = await getSharedData(groupId);
  return <GamesClient initialGames={games} pointsNights={pointsNights} avatarMap={avatarMap} settlementPairs={settlements} />;
}
