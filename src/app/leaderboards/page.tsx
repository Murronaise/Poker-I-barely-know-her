import Link from "next/link";
import { Trophy, Swords, Coins, Medal } from "lucide-react";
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

      {/* Header plaque: trophy medallion, engraved title, gold-into-green foil */}
      <div className="relative mb-4 shrink-0 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.35)]">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-6 h-px bg-[linear-gradient(to_right,transparent,rgba(250,204,21,0.75)_30%,rgba(255,255,255,0.45)_50%,rgba(57,255,20,0.7)_70%,transparent)]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_0%_0%,rgba(250,204,21,0.10),transparent_55%),radial-gradient(ellipse_at_100%_100%,rgba(57,255,20,0.07),transparent_55%)]"
        />
        <Trophy
          aria-hidden="true"
          size={140}
          strokeWidth={1}
          className="pointer-events-none absolute -right-6 -bottom-8 text-yellow-300/[0.06] rotate-12"
        />
        <div className="relative flex items-center gap-3 md:gap-4 p-4 md:p-5">
          <div
            className="relative w-12 h-12 md:w-14 md:h-14 rounded-full flex items-center justify-center shrink-0"
            style={{
              background: "radial-gradient(circle at 35% 30%, rgba(253,230,138,0.35), rgba(250,204,21,0.10) 60%, rgba(0,0,0,0.3))",
              boxShadow: "inset 0 0 0 1.5px rgba(250,204,21,0.55), inset 0 0 0 5px rgba(0,0,0,0.25), inset 0 0 0 6px rgba(250,204,21,0.25), 0 0 22px rgba(250,204,21,0.25)",
            }}
          >
            <Trophy className="text-yellow-300 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]" size={22} />
          </div>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-black tracking-widest uppercase mb-1">
              <span className="text-[#39FF14]">Leaderboards</span>
              <span aria-hidden="true" className="w-1 h-1 rounded-full bg-white/30" />
              <span className="text-yellow-300/80 truncate">{activeSeason ? activeSeason.label : "All time"}</span>
            </p>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none bg-gradient-to-b from-white to-white/70 bg-clip-text text-transparent">
              {category.title}
            </h1>
            <p className="text-white/50 text-base mt-2">
              {category.subtitle}
              {activeSeason ? ` ${activeSeason.label} only.` : ""}
            </p>
          </div>
          <Link
            href="/rivals"
            className="ml-auto shrink-0 min-h-11 hidden sm:inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/10 bg-black/40 text-xs font-bold tracking-widest uppercase text-white/70 hover:text-[#39FF14] hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.25)] transition-all"
          >
            <Swords size={14} className="text-[#39FF14]" />
            Head-to-head
          </Link>
        </div>
      </div>

      {/* On phones the Rivals button sits here so the title has the full width */}
      <div className={`mb-3 shrink-0 flex items-stretch gap-2 ${hasAwardsYear ? "" : "sm:hidden"}`}>
        <Link
          href="/rivals"
          className="sm:hidden min-h-11 inline-flex items-center gap-1.5 px-3 rounded-lg border border-white/10 bg-black/30 text-xs font-bold tracking-widest uppercase text-white/70 hover:text-[#39FF14] hover:border-[#39FF14]/40 transition-colors"
        >
          <Swords size={14} className="text-[#39FF14]" />
          Rivals
        </Link>
        {hasAwardsYear && (
          <Link
            href={`/recap/${awardsYear}#awards`}
            className="group relative min-h-11 inline-flex items-stretch rounded-lg border border-yellow-400/40 bg-[linear-gradient(135deg,rgba(250,204,21,0.16),rgba(250,204,21,0.04))] text-yellow-300 font-bold text-xs tracking-widest uppercase overflow-hidden hover:shadow-[0_0_18px_rgba(250,204,21,0.3)] transition-shadow"
          >
            <span className="inline-flex items-center gap-2 px-3">
              <Medal size={14} />
              {awardsYear} Awards
            </span>
            {/* Ticket stub */}
            <span aria-hidden="true" className="inline-flex items-center px-2 border-l border-dashed border-yellow-400/40 bg-yellow-400/10 text-[10px] text-yellow-300/80">
              ★
            </span>
          </Link>
        )}
      </div>

      {/* Season switcher — All time (default) / this year / each year and
          quarter that has games. URL-driven (?season=2026-Q4), keeps the
          selected category when switching. */}
      <nav aria-label="Season" className="mb-3 shrink-0 min-w-0">
        <EdgeFadeRow className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                className={`shrink-0 min-h-9 inline-flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase px-3 py-1.5 rounded-full border transition-all ${
                  active
                    ? "bg-[linear-gradient(135deg,rgba(57,255,20,0.22),rgba(57,255,20,0.06))] border-[#39FF14]/60 text-[#39FF14] shadow-[0_0_14px_rgba(57,255,20,0.25),inset_0_1px_0_rgba(255,255,255,0.12)]"
                    : s.kind === "quarter"
                      ? "bg-black/20 border-white/5 text-white/40 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                      : "bg-black/30 border-white/10 text-white/60 hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? "bg-[#39FF14] shadow-[0_0_6px_#39FF14]" : s.kind === "quarter" ? "bg-white/15" : s.kind === "year" ? "bg-yellow-300/50" : "bg-white/30"
                  }`}
                />
                {s.label}
              </Link>
            );
          })}
        </EdgeFadeRow>
      </nav>

      {seasonResult && <SeasonStandings result={seasonResult} avatarMap={avatarMap} taglineMap={taglineMap} />}

      {/* Category Switcher — sticky on mobile so users can change category
          without scrolling back to the top. Becomes static again from md up.
          Each board is an engraved name plate with its shelf number. */}
      <nav
        aria-label="Leaderboard categories"
        className="sticky top-[60px] md:top-0 md:static -mx-4 md:mx-0 px-4 md:px-0 py-2 md:py-0 mb-4 shrink-0 min-w-0 z-30 bg-[#0E1117]/85 md:bg-transparent backdrop-blur-md md:backdrop-blur-0 border-b border-white/5 md:border-0"
      >
        <EdgeFadeRow className="flex md:flex-wrap gap-1.5 overflow-x-auto md:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {leaderboardCategoryOrder.map((slug, i) => {
            const c = leaderboardCategories[slug];
            const active = slug === category.slug;
            return (
              <Link
                key={slug}
                href={hrefFor(slug, activeSeason?.id ?? null)}
                aria-current={active ? "page" : undefined}
                className={`group shrink-0 min-h-9 inline-flex items-center gap-2 text-xs font-bold tracking-widest uppercase pl-1.5 pr-3 py-1 rounded-md border transition-all ${
                  active
                    ? "bg-[linear-gradient(180deg,rgba(57,255,20,0.2),rgba(57,255,20,0.06))] border-[#39FF14]/60 text-[#39FF14] shadow-[0_0_16px_rgba(57,255,20,0.3),inset_0_1px_0_rgba(255,255,255,0.15)]"
                    : "bg-[linear-gradient(180deg,rgba(255,255,255,0.05),rgba(0,0,0,0.25))] border-white/10 text-white/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] hover:border-[#39FF14]/40 hover:text-[#39FF14]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded text-[10px] font-black tabular-nums ${
                    active ? "bg-[#39FF14] text-black" : "bg-black/40 text-white/35 group-hover:text-[#39FF14]/80"
                  }`}
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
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
        <div className="relative bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-3 md:p-5 mb-4 shrink-0 flex flex-col md:flex-1 md:max-h-[720px] shadow-[0_10px_40px_rgba(0,0,0,0.35)]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 inset-x-6 h-px bg-[linear-gradient(to_right,transparent,rgba(250,204,21,0.7)_30%,rgba(255,255,255,0.4)_50%,rgba(57,255,20,0.7)_70%,transparent)]"
          />
          <div className="flex items-center justify-between mb-3 gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span
                aria-hidden="true"
                className="inline-flex w-9 h-9 rounded-lg items-center justify-center shrink-0 border border-[#39FF14]/30 bg-[linear-gradient(135deg,rgba(57,255,20,0.18),rgba(250,204,21,0.10))]"
              >
                <Coins size={16} className="text-[#39FF14]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base md:text-lg font-black tracking-widest uppercase">
                  {activeSeason ? `${activeSeason.label} Profit` : "Lifetime Profit"}
                </h2>
                <p className="text-sm text-white/40 mt-0.5">
                  {activeSeason
                    ? "Net per player across this season's sessions."
                    : "Net per player across every recorded session."}
                </p>
              </div>
            </div>
            <span aria-hidden="true" className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-2.5 py-1 text-[10px] font-black tracking-[0.2em] uppercase text-yellow-300/90">
              <Trophy size={11} />
              Chip count
            </span>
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
        <div className="relative mb-4 shrink-0 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] backdrop-blur-xl px-4 py-8 flex flex-col items-center text-center">
          {/* An empty podium */}
          <div aria-hidden="true" className="flex items-end gap-1 mb-3 opacity-60">
            <span className="w-8 h-5 rounded-t border border-b-0 border-dashed border-white/20" />
            <span className="w-8 h-8 rounded-t border border-b-0 border-dashed border-yellow-300/30 flex items-start justify-center pt-1">
              <Trophy size={12} className="text-yellow-300/40" />
            </span>
            <span className="w-8 h-3.5 rounded-t border border-b-0 border-dashed border-white/20" />
          </div>
          <p className="text-sm font-bold text-white/60">The podium&apos;s empty</p>
          <p className="text-sm text-white/40 mt-1">
            Nobody qualifies for this board in {activeSeason.label} yet.
          </p>
        </div>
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
