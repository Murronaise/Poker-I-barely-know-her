import Link from "next/link";
import { Trophy, Swords } from "lucide-react";
import LeaderboardRace from "@/components/LeaderboardRace";
import LifetimeProfitChart from "@/components/LazyLifetimeProfitChart";
import { getSharedData } from "@/lib/shared-data";
import {
  computeLeaderboardCategories,
  leaderboardCategoryOrder,
} from "@/lib/leaderboard-data";
import BackLink from "@/components/BackLink";
import EdgeFadeRow from "@/components/EdgeFadeRow";
import SeasonStandings from "@/components/SeasonStandings";
import {
  computeSeason,
  currentSeasonIds,
  gamesInSeason,
  listSeasons,
  parseSeasonId,
} from "@/lib/seasons";

export default async function LeaderboardsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; season?: string }>;
}) {
  // Games and avatars come from the shared server cache (no database call
  // on a warm cache); see src/lib/shared-data.ts.
  // statGames = games with admin name merges applied, so a merged player is one row.
  const { statGames: effectiveGames, avatarMap, taglineMap } = await getSharedData();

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
  const hrefFor = (slug: string, seasonId: string | null) =>
    `/leaderboards?category=${slug}${seasonId ? `&season=${seasonId}` : ""}`;

  const leaderboardCategories = computeLeaderboardCategories(allGames);

  // Landing defaults to the chart-only "The Rich List" view; Money
  // Printer and the rest are reachable via the category switcher.
  const rawCategory = resolvedParams?.category;
  const requested = typeof rawCategory === "string" ? rawCategory : (Array.isArray(rawCategory) ? rawCategory[0] : "overall-winners");
  
  const fallbackCategory = {
    slug: "overall-winners",
    title: "The Rich List",
    subtitle: "Lifetime profit, top to bottom. Who's minted and who's skint.",
    metricLabel: "Profit",
    rows: [],
  };
  const category = (leaderboardCategories && Object.hasOwn(leaderboardCategories, requested) && leaderboardCategories[requested]) || leaderboardCategories?.["overall-winners"] || fallbackCategory;

  const categoryRows = category?.rows || [];

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <BackLink fallbackHref="/" fallbackLabel="Dashboard" className="mb-4 shrink-0" />

      <div className="flex items-center gap-3 mb-5 shrink-0">
        <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20 shrink-0">
          <Trophy className="text-[#39FF14]" size={22} />
        </div>
        <div>
          <p className="text-[#39FF14] text-xs font-black tracking-widest uppercase mb-1">Leaderboards</p>
          <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
            {category.title}
          </h1>
          <p className="text-white/50 text-base mt-2">
            {category.subtitle}
            {activeSeason ? ` ${activeSeason.label} only.` : ""}
          </p>
        </div>
        <Link
          href="/rivals"
          className="ml-auto shrink-0 min-h-11 hidden sm:inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/10 bg-black/30 text-xs font-bold tracking-widest uppercase text-white/70 hover:text-[#39FF14] hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.25)] transition-all"
        >
          <Swords size={14} className="text-[#39FF14]" />
          Head-to-head
        </Link>
      </div>

      {/* On phones the Rivals button sits here so the title has the full width */}
      <div className={`mb-3 shrink-0 flex items-stretch gap-2 ${hasAwardsYear ? "" : "sm:hidden"}`}>
        <Link
          href="/rivals"
          className="sm:hidden min-h-11 inline-flex items-center gap-1.5 px-3 rounded-lg border border-white/10 bg-black/30 text-xs font-bold tracking-widest uppercase text-white/70"
        >
          <Swords size={14} className="text-[#39FF14]" />
          Rivals
        </Link>
        {hasAwardsYear && (
          <Link
            href={`/recap/${awardsYear}#awards`}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-yellow-400/10 border border-yellow-400/30 text-yellow-400 hover:bg-yellow-400/20 transition-colors font-bold text-xs tracking-widest uppercase"
          >
            <Trophy size={14} />
            {awardsYear} Awards
          </Link>
        )}
      </div>

      {/* Season switcher — All time (default) / this year / each year and
          quarter that has games. URL-driven (?season=2026-Q4), keeps the
          selected category when switching. */}
      <nav aria-label="Season" className="mb-3 shrink-0 min-w-0">
        <EdgeFadeRow className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[{ id: null as string | null, label: "All time", kind: "all" }, ...seasons.map((s) => ({
            id: s.id as string | null,
            label: s.kind === "year" && s.id === thisYearId ? "This year" : s.label,
            kind: s.kind,
          }))].map((s) => {
            const active = (s.id ?? null) === (activeSeason?.id ?? null);
            return (
              <Link
                key={s.id ?? "all"}
                href={hrefFor(category.slug, s.id)}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 min-h-9 inline-flex items-center text-xs font-bold tracking-widest uppercase px-3 py-1.5 rounded-full border transition-colors ${
                  active
                    ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14] shadow-[0_0_14px_rgba(57,255,20,0.25)]"
                    : s.kind === "quarter"
                      ? "bg-black/20 border-white/5 text-white/40 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                      : "bg-black/30 border-white/10 text-white/60 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                }`}
              >
                {s.label}
              </Link>
            );
          })}
        </EdgeFadeRow>
      </nav>

      {seasonResult && <SeasonStandings result={seasonResult} avatarMap={avatarMap} taglineMap={taglineMap} />}

      {/* Category Switcher — sticky on mobile so users can change category
          without scrolling back to the top. Becomes static again from md up. */}
      <nav
        aria-label="Leaderboard categories"
        className="sticky top-[60px] md:top-0 md:static -mx-4 md:mx-0 px-4 md:px-0 py-2 md:py-0 mb-4 shrink-0 min-w-0 z-30 bg-[#0E1117]/85 md:bg-transparent backdrop-blur-md md:backdrop-blur-0 border-b border-white/5 md:border-0"
      >
        <EdgeFadeRow className="flex md:flex-wrap gap-1.5 overflow-x-auto md:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {leaderboardCategoryOrder.map((slug) => {
            const c = leaderboardCategories[slug];
            const active = slug === category.slug;
            return (
              <Link
                key={slug}
                href={hrefFor(slug, activeSeason?.id ?? null)}
                aria-current={active ? "page" : undefined}
                className={`shrink-0 min-h-9 inline-flex items-center text-xs font-bold tracking-widest uppercase px-3 py-1.5 rounded-md border transition-colors ${
                  active
                    ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14]"
                    : "bg-black/30 border-white/10 text-white/60 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                }`}
              >
                {c.title}
              </Link>
            );
          })}
        </EdgeFadeRow>
      </nav>

      {/* "The Rich List" landing: lead with the dashboard's chip-stack
          chart so every player is visible at once.
          The named categories (Money Printer, The Pit, etc.) keep their
          race layout because their metrics don't share
          a single comparable axis. */}
      {category.slug === "overall-winners" ? (
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-3 md:p-5 mb-4 shrink-0 flex flex-col md:flex-1 md:max-h-[720px]">
          <div className="flex items-end justify-between mb-3 gap-3 shrink-0">
            <div>
              <h2 className="text-base md:text-lg font-black tracking-widest uppercase">
                {activeSeason ? `${activeSeason.label} Profit` : "Lifetime Profit"}
              </h2>
              <p className="text-sm text-white/40 mt-1">
                {activeSeason
                  ? "Net per player across this season's sessions."
                  : "Net per player across every recorded session."}
              </p>
            </div>
          </div>
          {/* The chart fits the card width at any size: on narrow screens it
              switches to rotated names + a slim y-axis so all players show
              at 320–375px. Only a very large roster falls back to a
              scroller, and the chart then draws its own swipe hint.
              320px tall on phones; from md up it takes the height left on
              screen, never below 280px (the page scrolls instead). */}
          <div className="relative h-[320px] md:h-auto md:flex-1 md:min-h-[280px]">
            <div className="absolute inset-0">
              <LifetimeProfitChart games={allGames} />
            </div>
          </div>
        </div>
      ) : null}

      {activeSeason && category.slug !== "overall-winners" && categoryRows.length === 0 && (
        <p className="text-sm text-white/40 mb-4">
          Nobody qualifies for this board in {activeSeason.label} yet.
        </p>
      )}

      {category.slug !== "overall-winners" && categoryRows.length > 0 && (
        <LeaderboardRace
          // A new board or season starts the race again.
          key={`${category.slug}-${activeSeason?.id ?? "all"}`}
          rows={categoryRows}
          avatarMap={avatarMap}
          taglineMap={taglineMap}
          metricLabel={category.metricLabel}
        />
      )}
    </main>
  );
}
