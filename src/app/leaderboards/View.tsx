import { drawForGroup } from "@/lib/groups/settings-db";
import Link from "@/lib/groups/nav";
import { Trophy, Swords, Coins, Medal } from "@/components/icons";
import LifetimeProfitChart from "@/components/LazyLifetimeProfitChart";
import { getSharedData } from "@/lib/shared-data";
import {
  computeLeaderboardCategories,
  leaderboardCategoryOrder,
} from "@/lib/leaderboard-data";
import BackLink from "@/components/BackLink";
import SeasonStandings from "@/components/SeasonStandings";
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

/** The two buttons beside Back. */
const BESIDE =
  "shrink-0 min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/10 bg-white/5 text-sm font-bold text-white/80 hover:text-white hover:border-[#7DFF62]/40 transition-colors";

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
  const { statGames: effectiveGames, pointsNights, avatarMap, taglineMap } = await getSharedData(groupId);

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
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto overflow-x-clip bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(7,9,9,1)_60%)] text-[#FBF2E0] px-4 md:px-6 xl:px-12 py-5">
      <div className="mb-2 md:mb-4 shrink-0 flex items-center gap-2">
        <BackLink fallbackHref="/" fallbackLabel="Home" short className="mr-auto min-w-0" />
        <Link href="/rivals" className={BESIDE}>
          <Swords size={14} aria-hidden="true" className="max-[374px]:hidden text-[#7DFF62]" />
          Rivals
        </Link>
        {hasAwardsYear && (
          <Link href={`/recap/${awardsYear}#awards`} aria-label={`${awardsYear} Awards`} className={BESIDE}>
            <Medal size={14} aria-hidden="true" className="max-[374px]:hidden text-yellow-400" />
            Awards
          </Link>
        )}
      </div>
      <Boards
        boards={leaderboardCategoryOrder.map((slug) => categories[slug]).filter((c) => c.slug !== "the-silverware" || c.rows.length > 0)}
        season={activeSeason && { id: activeSeason.id, label: activeSeason.label }}
        seasons={[
          { id: null, label: "All time", kind: "all" },
          ...seasons.map((s) => ({ id: s.id, label: s.kind === "year" && s.id === thisYearId ? "This year" : s.label, kind: s.kind })),
        ]}
        avatarMap={avatarMap}
        taglineMap={taglineMap}
        nights={replayNights(allGames)}
        standings={seasonResult && <SeasonStandings result={seasonResult} avatarMap={avatarMap} taglineMap={taglineMap} />}
        // The same profits as chips: the race shows the order, this shows how
        // far apart the stacks are. Only profit gets one, because the other
        // boards don't share a single comparable axis.
        profits={
          allGames.length > 0 && (
            <div className="relative bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-3 md:p-5 mb-4 shrink-0 flex flex-col shadow-[0_10px_40px_rgba(0,0,0,0.35)]">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 inset-x-6 h-px bg-[linear-gradient(to_right,transparent,rgba(232,201,143,0.7)_30%,rgba(255,255,255,0.4)_50%,rgba(57,255,20,0.7)_70%,transparent)]"
              />
              <div className="flex items-center justify-between mb-3 gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="inline-flex w-9 h-9 rounded-lg items-center justify-center shrink-0 border border-[#7DFF62]/30 bg-[linear-gradient(135deg,rgba(57,255,20,0.18),rgba(232,201,143,0.10))]"
                  >
                    <Coins size={16} className="text-[#7DFF62]" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-lg md:text-xl font-black tracking-tight">
                      {activeSeason ? `${activeSeason.label} profit` : "Lifetime profit"}
                    </h2>
                    <p className="text-sm text-white/55 mt-0.5">
                      {activeSeason
                        ? "Net per player across this season's nights."
                        : "Net per player across every night we've played."}
                    </p>
                  </div>
                </div>
                <span aria-hidden="true" className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-2.5 py-1 text-xs font-black text-yellow-300/90">
                  <Trophy size={11} />
                  Chip count
                </span>
              </div>
              {/* The chart fits the card width at any size: on narrow screens it
                  switches to rotated names + a slim y-axis so all players show
                  at 320–375px. Only a very large roster falls back to a
                  scroller, and the chart then draws its own swipe hint.
                  Fixed height: it sits under the race, so the page scrolls to it. */}
              <div className="relative h-[320px] md:h-[380px]">
                <div className="absolute inset-0">
                  <LifetimeProfitChart games={allGames} />
                </div>
              </div>
            </div>
          )
        }
      />
    </main>
  );
}
