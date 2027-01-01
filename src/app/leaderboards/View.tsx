import { drawForGroup } from "@/lib/groups/settings-db";
import Row, { Heading } from "@/components/vault/Row";
import LifetimeProfitChart from "@/components/LazyLifetimeProfitChart";
import { getSharedData } from "@/lib/shared-data";
import {
  computeLeaderboardCategories,
  leaderboardCategoryOrder,
} from "@/lib/leaderboard-data";
import {
  computeSeason,
  currentSeasonIds,
  gamesInSeason,
  listSeasons,
  parseSeasonId,
} from "@/lib/seasons";
import { replayNights } from "@/lib/standings-replay";
import { pointsNightDate } from "@/lib/points-night";
import Boards from "./Boards";

export default async function LeaderboardsPage({
  searchParams,
  groupId,
}: {
  groupId: string;
  searchParams: Promise<{ season?: string }>;
}) {
  await drawForGroup(groupId);
  // Games and avatars come from the shared server cache (no database call
  // on a warm cache); see src/lib/shared-data.ts.
  // statGames = games with admin name merges applied, so a merged player is one row.
  const { statGames: effectiveGames, pointsNights, aliasPairs, avatarMap, taglineMap } = await getSharedData(groupId);

  const resolvedParams = searchParams ? await searchParams : {};

  // ?season=2026-Q4 (a quarter) or ?season=2026 (a year) scopes every board
  // to that season's games. No/unknown season = All time, exactly as before.
  const rawSeason = resolvedParams?.season;
  const seasonParam = Array.isArray(rawSeason) ? rawSeason[0] : rawSeason;
  const now = new Date();
  const seasons = listSeasons(effectiveGames);
  const seasonIds = new Set(seasons.map((s) => s.id));
  const requestedSeason = parseSeasonId(seasonParam);
  const activeSeason = requestedSeason && seasonIds.has(requestedSeason.id) ? requestedSeason : null;
  const allGames = activeSeason ? gamesInSeason(effectiveGames, activeSeason) : effectiveGames;
  const seasonResult = activeSeason ? computeSeason(effectiveGames, activeSeason, now) : null;
  const thisYearId = currentSeasonIds(now).year;
  const awardsYear = now.getFullYear();
  const hasAwardsYear = seasons.some((s) => s.id === String(awardsYear));
  const categories = computeLeaderboardCategories(
    allGames,
    activeSeason
      ? pointsNights.filter((n) => pointsNightDate(n) >= activeSeason.start && pointsNightDate(n) <= activeSeason.end)
      : pointsNights,
  );

  return (
    <main className="flex flex-1 flex-col overflow-x-clip bg-[#070909] text-white md:min-h-0 md:overflow-y-auto">
      <Boards
        boards={leaderboardCategoryOrder.map((slug) => categories[slug]).filter((c) => c.slug !== "the-silverware" || c.rows.length > 0)}
        season={seasonResult}
        seasons={[
          { id: null, label: "All time" },
          ...seasons.map((s) => ({ id: s.id, label: s.kind === "year" && s.id === thisYearId ? "This year" : s.label })),
        ]}
        aliasPairs={aliasPairs}
        avatarMap={avatarMap}
        taglineMap={taglineMap}
        nights={replayNights(allGames)}
        // The same profits as chips, which shows how far apart the stacks are.
        // Only profit gets one: the other boards don't share a single scale.
        profits={
          allGames.length > 0 && (
            <section aria-label="Profit in chips" className="mt-7">
              <Heading>{activeSeason ? `${activeSeason.label} profit` : "Lifetime profit"}</Heading>
              <p className="mb-4 text-[14.5px] text-[#C9C4B8]">{activeSeason ? "Everybody's profit from this season's nights, in chips." : "Everybody's profit from every night, in chips."}</p>
              <div className="relative h-[320px]">
                <LifetimeProfitChart games={allGames} />
              </div>
            </section>
          )
        }
        more={
          <nav aria-label="More about the players" className="mt-7">
            <Row icon="swords" title="Rivals" detail="Put any two players side by side" href="/rivals" />
            {hasAwardsYear && <Row icon="star" title={`${awardsYear} Awards`} detail="Who's winning what this year" href={`/recap/${awardsYear}#awards`} />}
          </nav>
        }
      />
    </main>
  );
}
