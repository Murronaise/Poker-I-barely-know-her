import Dashboard from "@/components/home/Dashboard";
import { pointsNightDate } from "@/lib/points-night";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import { getNextGameData } from "@/lib/shared-next-game";

// Built on the server from the shared cache (src/lib/shared-data.ts), so the
// numbers are in the HTML. The cache is dropped whenever a game, player or
// settlement changes; this is only the backstop (keep it equal to
// SAFETY_REVALIDATE_SECONDS).
export const revalidate = 300;

export default async function Home() {
  const [{ games, pointsNights, aliasPairs, avatarMap, directory }, nextGame] = await Promise.all([getSharedData(GROUP_ONE), getNextGameData(GROUP_ONE)]);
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
