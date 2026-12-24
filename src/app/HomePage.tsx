import Dashboard from "@/components/home/Dashboard";
import { pointsNightDate } from "@/lib/points-night";
import { getSharedData } from "@/lib/shared-data";
import { getNextGameData } from "@/lib/shared-next-game";

export default async function Home({ groupId }: { groupId: string }) {
  const [{ games, pointsNights, aliasPairs, avatarMap, directory }, nextGame] = await Promise.all([getSharedData(groupId), getNextGameData(groupId)]);
  return (
    <Dashboard
      initialGames={games}
      pointsDates={pointsNights.map(pointsNightDate)}
      recentPointsNights={pointsNights.slice(0, 4)}
      aliasPairs={aliasPairs}
      avatarMap={avatarMap}
      registeredNames={directory.map((d) => d.playerName)}
      nextGame={nextGame}
      renderedAt={new Date().toISOString()}
    />
  );
}
