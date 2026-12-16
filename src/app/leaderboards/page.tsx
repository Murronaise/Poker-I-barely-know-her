import Link from "next/link";
import { Trophy, Crown, Medal, ArrowUpRight, ArrowDownRight, Minus, Swords } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayerTagline from "@/components/PlayerTagline";
import CountUpNumber from "@/components/CountUpNumber";
import LifetimeProfitChart from "@/components/LazyLifetimeProfitChart";
import { getSharedData } from "@/lib/shared-data";
import {
  computeLeaderboardCategories,
  leaderboardCategoryOrder,
} from "@/lib/leaderboard-data";
import BackLink from "@/components/BackLink";
import { isNegativeFormatted } from "@/lib/money";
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
  const podium = categoryRows.slice(0, 3);
  const rest = categoryRows.slice(3);

  // Render podium in visual order (2nd, 1st, 3rd) instead of using CSS `order`.
  // CSS order shuffles paint but leaves DOM at 1-2-3, which means tab order
  // and screen-reader announcement disagree with what the user sees.
  const podiumVisual =
    podium.length >= 3
      ? [
          podium.find((p) => p.rank === 2),
          podium.find((p) => p.rank === 1),
          podium.find((p) => p.rank === 3),
        ].filter((p): p is (typeof podium)[number] => Boolean(p))
      : podium;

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
          className="ml-auto shrink-0 min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border border-white/10 bg-black/30 text-xs font-bold tracking-widest uppercase text-white/70 hover:text-[#39FF14] hover:border-[#39FF14]/40 hover:shadow-[0_0_20px_rgba(57,255,20,0.25)] transition-all"
        >
          <Swords size={14} className="text-[#39FF14]" />
          <span className="hidden sm:inline">Head-to-head</span>
          <span className="sm:hidden">Rivals</span>
        </Link>
      </div>

      {hasAwardsYear && (
        <div className="mb-3 shrink-0 flex">
          <Link
            href={`/recap/${awardsYear}#awards`}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-yellow-400/10 border border-yellow-400/30 text-yellow-400 hover:bg-yellow-400/20 transition-colors font-bold text-xs tracking-widest uppercase"
          >
            <Trophy size={14} />
            {awardsYear} Awards
          </Link>
        </div>
      )}

      {/* Season switcher — All time (default) / this year / each year and
          quarter that has games. URL-driven (?season=2026-Q4), keeps the
          selected category when switching. */}
      <nav aria-label="Season" className="mb-3 shrink-0">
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
        className="sticky top-[60px] md:top-0 md:static -mx-4 md:mx-0 px-4 md:px-0 py-2 md:py-0 mb-4 shrink-0 z-30 bg-[#0E1117]/85 md:bg-transparent backdrop-blur-md md:backdrop-blur-0 border-b border-white/5 md:border-0"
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
          chart instead of a podium so every player is visible at once.
          The named categories (Money Printer, The Pit, etc.) keep their
          podium + ranked-table layout because their metrics don't share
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

      {/* Top 3 Podium — DOM is rendered in *visual* order (2-1-3) so tab order
          and screen-reader announcement match what's on screen. Extra top
          padding keeps the crown above #1 from overlapping the switcher. */}
      {category.slug !== "overall-winners" && podiumVisual.length > 0 && (
        <div className="grid grid-cols-3 gap-2 md:gap-4 mb-4 mt-6 md:mt-8 items-end shrink-0">
          {podiumVisual.map((row) => {
            const realRank = row.rank;
            // Mobile heights bumped: avatar + name row + rank/win row + value
            // strip + padding was overflowing the old 210/190/180 boxes (rank
            // was clipping the value). The sm/md sizes are unchanged because
            // there's no overlap once the layout switches back to single-row.
            const heightClass =
              realRank === 1
                ? "h-[260px] sm:h-[240px] md:h-[270px]"
                : realRank === 2
                  ? "h-[240px] sm:h-[215px] md:h-[240px]"
                  : "h-[230px] sm:h-[200px] md:h-[225px]";
            // Rank-2 used `gray-300` which sits outside the rest of the
            // palette (cyan is the canonical "informational" secondary).
            // Switching to cyan keeps the podium tonally inside the app's
            // neon vocabulary.
            const accent =
              realRank === 1
                ? "border-yellow-400/60 shadow-[0_0_40px_rgba(250,204,21,0.3)] bg-gradient-to-b from-yellow-400/15 to-transparent"
                : realRank === 2
                  ? "border-cyan-400/50 shadow-[0_0_30px_rgba(34,211,238,0.18)] bg-gradient-to-b from-cyan-400/12 to-transparent"
                  : "border-orange-400/40 bg-gradient-to-b from-orange-400/10 to-transparent";
            const rankColor =
              realRank === 1
                ? "text-yellow-400"
                : realRank === 2
                  ? "text-cyan-400"
                  : "text-orange-400";
            const borderColor =
              realRank === 1
                ? "border-yellow-400"
                : realRank === 2
                  ? "border-cyan-400"
                  : "border-orange-400";
            return (
              <Link
                key={row.player}
                href={`/profile/${encodeURIComponent(row.player.toLowerCase().replace(/ /g, "-"))}`}
                aria-label={`Rank ${realRank}: ${row.player} — ${row.value}`}
                className="group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 rounded-2xl"
              >
                <div
                  className={`relative rounded-2xl border ${accent} ${heightClass} flex flex-col items-center p-3 md:p-4 pt-6 md:pt-7 gap-2 transition-transform group-hover:-translate-y-1`}
                >
                  <div className="absolute -top-5 md:-top-6 left-1/2 -translate-x-1/2 flex items-center justify-center">
                    {realRank === 1 ? (
                      <Crown
                        className="text-yellow-400 drop-shadow-[0_0_12px_rgba(250,204,21,0.7)]"
                        size={26}
                      />
                    ) : (
                      <Medal className={rankColor} size={22} />
                    )}
                  </div>

                  {/* Layout: avatar centred at top, rank + win-rate flanking, name + value below.
                      Stays compact on phones; expands on tablet+. */}
                  <div className="flex flex-col items-center w-full gap-1.5 sm:gap-2 flex-1 min-h-0">
                    <PlayerAvatar
                      name={row.player}
                      avatarUrl={avatarMap[row.player]}
                      size={realRank === 1 ? 72 : 56}
                      className={`sm:hidden rounded-full border-[3px] shadow-lg ${borderColor} ${
                        realRank === 1
                          ? "shadow-yellow-400/30"
                          : realRank === 2
                            ? "shadow-cyan-400/20"
                            : "shadow-orange-400/20"
                      }`}
                    />
                    <PlayerAvatar
                      name={row.player}
                      avatarUrl={avatarMap[row.player]}
                      size={realRank === 1 ? 128 : 104}
                      className={`hidden sm:block rounded-full border-[3px] shadow-lg ${borderColor} ${
                        realRank === 1
                          ? "shadow-yellow-400/30"
                          : realRank === 2
                            ? "shadow-cyan-400/20"
                            : "shadow-orange-400/20"
                      }`}
                    />
                    {/* On mobile, give the name its own full-width row above
                        rank+win — squeezing it between the two flanking cells
                        on a 360px viewport left ~70px for names like "Tristan"
                        and they were truncating with an ellipsis. From sm up
                        we keep the original single-row layout where there's
                        plenty of width. */}
                    <div className="flex flex-col w-full gap-1.5 mt-auto sm:hidden">
                      <p className="font-black text-white text-sm text-center truncate w-full px-1">
                        {row.player}
                      </p>
                      <PlayerTagline text={taglineMap[row.player]} className="text-center truncate w-full px-1" />
                      <div className="flex items-center justify-between w-full gap-1">
                        <div className="flex flex-col items-center shrink-0">
                          <span className={`text-base font-black leading-none ${rankColor}`}>
                            #{realRank}
                          </span>
                          <span className="text-xs text-white/40 font-bold uppercase tracking-widest mt-0.5">
                            {row.sessions} games
                          </span>
                        </div>
                        <div className="flex flex-col items-center shrink-0">
                          <span className="text-sm font-bold text-cyan-400 leading-none">
                            {row.winRate}
                          </span>
                          <span className="text-xs text-white/40 font-bold uppercase tracking-widest mt-0.5">
                            win
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="hidden sm:flex items-center justify-between w-full gap-2 mt-auto">
                      <div className="flex flex-col items-center shrink-0">
                        <span className={`text-xl font-black leading-none ${rankColor}`}>
                          #{realRank}
                        </span>
                        <span className="text-xs text-white/40 font-bold uppercase tracking-widest mt-0.5">
                          {row.sessions} games
                        </span>
                      </div>
                      <div className="flex-1 min-w-0 px-1">
                        <p className="font-black text-white text-base text-center truncate">
                          {row.player}
                        </p>
                        <PlayerTagline text={taglineMap[row.player]} className="text-center" />
                      </div>
                      <div className="flex flex-col items-center shrink-0">
                        <span className="text-base font-bold text-cyan-400 leading-none">
                          {row.winRate}
                        </span>
                        <span className="text-xs text-white/40 font-bold uppercase tracking-widest mt-0.5">
                          win
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Value at bottom */}
                  <div className="w-full text-center border-t border-white/10 pt-2 shrink-0">
                    <p
                      className={`text-base md:text-lg font-black ${
                        isNegativeFormatted(row?.value) ? "text-red-400" : "text-[#39FF14]"
                      }`}
                    >
                      <CountUpNumber text={row?.value || ""} />
                    </p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {activeSeason && category.slug !== "overall-winners" && categoryRows.length === 0 && (
        <p className="text-sm text-white/40 mb-4">
          Nobody qualifies for this board in {activeSeason.label} yet.
        </p>
      )}

      {/* Remaining rows */}
      {rest.length > 0 && (
        <div className="shrink-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col">
          {/* Header is hidden under md — phones get a card-row layout below
              and column labels would just be visual noise. */}
          <div
            role="row"
            className="hidden md:grid grid-cols-12 gap-3 px-4 py-2.5 border-b border-white/10 bg-black/20 text-xs font-bold text-white/40 uppercase tracking-widest shrink-0"
          >
            <div className="col-span-2 text-center">Rank</div>
            <div className="col-span-4">Player</div>
            <div className="col-span-2 text-right">{category.metricLabel}</div>
            <div className="col-span-2 text-center">Win Rate</div>
            <div className="col-span-2 text-center">Sessions</div>
          </div>

          <div className="divide-y divide-white/5">
            {rest.map((row, idx) => {
              const trendLabel =
                row?.trendDirection === "up"
                  ? "trending up"
                  : row?.trendDirection === "down"
                    ? "trending down"
                    : "no change";
              const valueIsNegative = isNegativeFormatted(row?.value);
              return (
                <Link
                  key={row?.player || idx}
                  href={`/profile/${encodeURIComponent((row?.player || "").toLowerCase().replace(/ /g, "-"))}`}
                  aria-label={`Rank ${row?.rank || ""}: ${row?.player || ""}, ${category?.metricLabel || ""} ${row?.value || ""}, win rate ${row?.winRate || ""}, ${row?.sessions || 0} sessions, ${trendLabel}`}
                  className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#39FF14]/60"
                >
                  {/* Mobile (<md): single-row card with avatar, name, value
                      stacked next to rank — readable on 360px screens. */}
                  <div className="md:hidden flex items-center gap-3 px-4 py-3 min-h-[64px] hover:bg-white/5 transition-colors group">
                    <div className="flex flex-col items-center justify-center w-10 shrink-0">
                      <span className="text-lg font-black text-white/50 leading-none">
                        #{row.rank}
                      </span>
                      <span aria-label={trendLabel} title={trendLabel} className="mt-1">
                        {row.trendDirection === "up" && (
                          <ArrowUpRight size={14} className="text-[#39FF14]" aria-hidden="true" />
                        )}
                        {row.trendDirection === "down" && (
                          <ArrowDownRight size={14} className="text-red-400" aria-hidden="true" />
                        )}
                        {row.trendDirection === "flat" && (
                          <Minus size={14} className="text-white/20" aria-hidden="true" />
                        )}
                      </span>
                    </div>
                    <PlayerAvatar
                      name={row?.player || ""}
                      avatarUrl={avatarMap[row?.player || ""]}
                      size={44}
                      className="rounded-full border border-white/10 group-hover:border-[#39FF14]/50 transition-colors shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-base group-hover:text-[#39FF14] transition-colors truncate">
                        {row?.player || ""}
                      </p>
                      <PlayerTagline text={taglineMap[row?.player || ""]} />
                      <p className="text-xs text-white/40 mt-0.5 tabular-nums">
                        {row?.winRate || "" } win · {row?.sessions || 0} games
                      </p>
                    </div>
                    <span
                      className={`font-black text-lg tabular-nums shrink-0 ${
                        valueIsNegative ? "text-red-400" : "text-[#39FF14]"
                      }`}
                    >
                      {row?.value || ""}
                    </span>
                  </div>

                  {/* Tablet+ (md+): full table grid. */}
                  <div className="hidden md:grid grid-cols-12 gap-3 px-4 py-3 items-center hover:bg-white/5 transition-colors group min-h-[56px]">
                    <div className="col-span-2 text-center flex items-center justify-center gap-2">
                      <span className="text-xl font-black text-white/40">#{row?.rank || ""}</span>
                      <span aria-label={trendLabel} title={trendLabel}>
                        {row?.trendDirection === "up" && (
                          <ArrowUpRight size={14} className="text-[#39FF14]" aria-hidden="true" />
                        )}
                        {row?.trendDirection === "down" && (
                          <ArrowDownRight size={14} className="text-red-400" aria-hidden="true" />
                        )}
                        {row?.trendDirection === "flat" && (
                          <Minus size={14} className="text-white/20" aria-hidden="true" />
                        )}
                      </span>
                    </div>
                    <div className="col-span-4 flex items-center gap-3 min-w-0">
                      <PlayerAvatar
                        name={row?.player || ""}
                        avatarUrl={avatarMap[row?.player || ""]}
                        size={48}
                        className="rounded-full border border-white/10 group-hover:border-[#39FF14]/50 transition-colors"
                      />
                      <div className="min-w-0">
                        <span className="block font-bold text-base group-hover:text-[#39FF14] transition-colors truncate">
                          {row?.player || ""}
                        </span>
                        <PlayerTagline text={taglineMap[row?.player || ""]} />
                      </div>
                    </div>
                    <div className="col-span-2 text-right">
                      <span
                        className={`font-black text-lg tabular-nums ${
                          valueIsNegative ? "text-red-400" : "text-[#39FF14]"
                        }`}
                      >
                        {row?.value || ""}
                      </span>
                    </div>
                    <div className="col-span-2 text-center font-semibold text-base text-white/70 tabular-nums">
                      {row?.winRate || ""}
                    </div>
                    <div className="col-span-2 text-center font-semibold text-base text-white/70 tabular-nums">
                      {row?.sessions || 0}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}
