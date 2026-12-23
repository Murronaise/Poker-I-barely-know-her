import Dashboard from "@/components/home/Dashboard";
import { getSharedData } from "@/lib/shared-data";
import { getNextGameData } from "@/lib/shared-next-game";

// Built on the server from the shared cache (src/lib/shared-data.ts), so the
// numbers are in the HTML. The cache is dropped whenever a game, player or
// settlement changes; this is only the backstop (keep it equal to
// SAFETY_REVALIDATE_SECONDS).
export const revalidate = 300;

export default async function Home() {
  const [{ games, aliasPairs, avatarMap, directory }, nextGame] = await Promise.all([getSharedData(), getNextGameData()]);
  return (
    <Dashboard
      initialGames={games}
      aliasPairs={aliasPairs}
      avatarMap={avatarMap}
      registeredNames={directory.map((d) => d.playerName)}
      nextGame={nextGame}
      renderedAt={new Date().toISOString()}
    />
  );
}
