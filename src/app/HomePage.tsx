import Dashboard from "@/components/home/Dashboard";
import { computeLeaderboardCategories } from "@/lib/leaderboard-data";
import { aliasMapFromPairs, applyAliasesToGames } from "@/lib/player-aliases";
import { pointsNightDate } from "@/lib/points-night";
import { getSharedData } from "@/lib/shared-data";
import { getNextGameData } from "@/lib/shared-next-game";

/** The four boards Home shows, and what each one counts. The rest are a tap away. */
const ON_HOME = {
  "overall-leader": "The most profit",
  "the-league": "The most league points",
  "the-jackpot": "The best single night",
  "the-heater": "Most wins in a row",
};

export default async function Home({ groupId }: { groupId: string }) {
  const [{ games, pointsNights, aliasPairs, avatarMap, directory }, nextGame] = await Promise.all([getSharedData(groupId), getNextGameData(groupId)]);
  const all = computeLeaderboardCategories(applyAliasesToGames(games, aliasMapFromPairs(aliasPairs)), pointsNights);
  const boards = Object.entries(ON_HOME).flatMap(([slug, counts]) => {
    const top = all[slug]?.rows[0];
    return top ? [{ slug, counts, title: all[slug].title, player: top.player, value: top.value }] : [];
  });
  return (
    <Dashboard
      initialGames={games}
      pointsDates={pointsNights.map(pointsNightDate)}
      recentPointsNights={pointsNights.slice(0, 4)}
      aliasPairs={aliasPairs}
      avatarMap={avatarMap}
      boards={boards}
      registeredNames={directory.map((d) => d.playerName)}
      nextGame={nextGame}
      renderedAt={new Date().toISOString()}
    />
  );
}
