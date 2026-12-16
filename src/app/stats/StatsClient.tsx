"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Coins,
  TrendingUp,
  TrendingDown,
  Activity,
  Crown,
  ChevronRight,
  Calendar,
  Pizza,
  Users,
  ArrowRight,
  Trophy,
  Clock,
  Flame,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useIsMounted } from "@/lib/use-hydration";
import { type HistoricalGame } from "@/lib/historical-games";
import { compareGamesNewestFirst, setGameStoreCache } from "@/lib/game-store";
import { aliasMapFromPairs, applyAliasesToGames } from "@/lib/player-aliases";
import { formatCurrency, formatGameDate, parseGameDate, parseDurationMinutes } from "@/lib/format";
import CountUpNumber from "@/components/CountUpNumber";
import { niceAxis } from "@/components/LifetimeProfitChart";
import { ChipStackShape, type ChipPalette } from "@/components/ChipStackShape";
import BackLink from "@/components/BackLink";
import { withGuests } from "@/lib/guests";

// Narrowest slot (px per session) before the pot chart stops squeezing bars
// and falls back to a horizontal scroller with a visible swipe hint.
const MIN_SESSION_SLOT = 22;

// Pot-size chips: cyan like the old flat bars, with the biggest pot in neon
// green. Defined once so the chart doesn't rebuild them on every render.
const POT_CHIPS: ChipPalette = { base: "#22d3ee", dark: "#155e75" };
const BIGGEST_POT_CHIPS: ChipPalette = { base: "#39FF14", dark: "#14532d" };

/** Track an element's width from a ResizeObserver callback (not an effect
 *  body); React 19 runs the returned cleanup when the node detaches. */
function useElementWidth<T extends HTMLElement>() {
  const [width, setWidth] = useState(0);
  const ref = useCallback((node: T | null) => {
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      setWidth((prev) => (prev === w ? prev : w));
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

// Rendered by the server page (./page.tsx) with the games from the shared
// server cache, so the numbers are in the HTML and the phone makes no
// Supabase calls for them.
export default function StatsClient({
  initialGames,
  aliasPairs,
}: {
  initialGames: HistoricalGame[];
  /** Admin name merges as [alias, canonical] pairs. */
  aliasPairs: [string, string][];
}) {
  const isMounted = useIsMounted();
  const router = useRouter();
  const [chartBoxRef, chartBoxWidth] = useElementWidth<HTMLDivElement>();
  const [chartScrolledToEnd, setChartScrolledToEnd] = useState(false);

  // Stats use the games with name merges applied; the cache below keeps the
  // names as written on the night because money screens read it.
  const gamesList = useMemo(
    () => applyAliasesToGames(initialGames, aliasMapFromPairs(aliasPairs)),
    [initialGames, aliasPairs],
  );
  // Data always arrives with the page now; kept so the skeleton branch below
  // stays available if that ever changes.
  const loaded = true;

  // Warm the browser-side games cache so pages that still read it open
  // instantly.
  useEffect(() => {
    setGameStoreCache(initialGames);
  }, [initialGames]);

  // Oldest → newest by real date. (Sorting by id was wrong: DB ids are
  // random, which put "30 May 2026" before Dec 2020.)
  const games = useMemo(
    () => [...gamesList].sort(compareGamesNewestFirst).reverse(),
    [gamesList],
  );
  const sessionCount = useMemo(() => games.length, [games]);
  const totalVolume = useMemo(() => games.reduce((sum, g) => sum + g.totalPot, 0), [games]);
  const totalBuyIns = useMemo(() => games.reduce(
    (sum, g) => sum + g.players.reduce((s, p) => s + p.buyIn, 0),
    0,
  ), [games]);
  const totalFood = useMemo(() => games.reduce(
    (sum, g) => sum + g.players.reduce((s, p) => s + p.food, 0),
    0,
  ), [games]);
  const avgPot = useMemo(() => sessionCount > 0 ? totalVolume / sessionCount : 0, [totalVolume, sessionCount]);
  const avgPlayers = useMemo(
    () => sessionCount > 0
      ? games.reduce((sum, g) => sum + g.players.length, 0) / sessionCount
      : 0,
    [games, sessionCount],
  );
  
  const biggestGame = useMemo(() => games.reduce(
    (best, g) => (g.totalPot > (best?.totalPot ?? 0) ? g : best),
    games[0] || null,
  ), [games]);
  
  const smallestGame = useMemo(() => games.reduce(
    (worst, g) => (g.totalPot < (worst?.totalPot ?? Infinity) ? g : worst),
    games[0] || null,
  ), [games]);

  // Hall of records (F9): longest game, by parsed duration — games with an
  // unparseable duration label are skipped rather than wrongly sorting as 0.
  const longestGame = useMemo(() => {
    let best: HistoricalGame | null = null;
    let bestMins = -1;
    for (const g of games) {
      const mins = parseDurationMinutes(g.duration);
      if (mins !== null && mins > bestMins) {
        best = g;
        bestMins = mins;
      }
    }
    return best ? { game: best, minutes: bestMins } : null;
  }, [games]);

  // Hall of records: biggest single-night win — the best (cashOut - buyIn)
  // by any one player in any one session, not a lifetime total.
  const biggestSingleWin = useMemo(() => {
    let bestPlayer: string | null = null;
    let bestGame: HistoricalGame | null = null;
    let bestNet = -Infinity;
    for (const g of games) {
      for (const p of g.players) {
        const net = p.cashOut - p.buyIn;
        if (net > bestNet) {
          bestNet = net;
          bestPlayer = p.name;
          bestGame = g;
        }
      }
    }
    return bestGame && bestPlayer ? { game: bestGame, player: bestPlayer, net: bestNet } : null;
  }, [games]);

  // Volume per player (sum of buy-ins across every session they joined).
  const playerVolume = useMemo(() => {
    const playerVolumeMap: Record<string, number> = {};
    games.forEach((g) =>
      g.players.forEach((p) => {
        playerVolumeMap[p.name] = (playerVolumeMap[p.name] ?? 0) + p.buyIn;
      }),
    );
    return Object.entries(playerVolumeMap)
      .map(([name, buyIn]) => ({ name, buyIn }))
      .sort((a, b) => b.buyIn - a.buyIn);
  }, [games]);

  // Per-session bar chart data (chronological). Axis labels are one short
  // format ("1 May"); when sessions span more than one year a small "'26"
  // line sits under each label so same-month sessions stay distinguishable.
  const { chartData, chartMeta, multiYear } = useMemo(() => {
    const rows = games.map((g) => {
      const parsed = parseGameDate(g.date);
      return {
        id: g.id,
        pot: g.totalPot,
        short: formatGameDate(g.date, { year: false }),
        // Same date split in two, for the stacked axis label ("31" / "Dec").
        dayLabel: parsed ? String(parsed.day) : "",
        monthLabel: parsed ? parsed.monthShort : "",
        year: parsed ? `’${String(parsed.year).slice(-2)}` : "",
        full: formatGameDate(g.date),
        yearNum: parsed?.year ?? null,
      };
    });
    const years = new Set(rows.map((r) => r.yearNum).filter((y) => y !== null));
    return {
      chartData: rows,
      chartMeta: new Map(rows.map((r) => [r.id, r])),
      multiYear: years.size > 1,
    };
  }, [games]);

  const chartCompact = chartBoxWidth > 0 && chartBoxWidth < 520;
  const chartTickFont = chartCompact ? 11 : 13;
  const chartYAxisWidth = chartCompact ? 44 : 60;
  const { max: potAxisMax, ticks: potAxisTicks } = useMemo(
    () => niceAxis(Math.max(0, ...chartData.map((d) => d.pot)), 4, 1.1),
    [chartData],
  );
  // Fit the card width; only a long history on a narrow phone scrolls.
  const chartMinWidth = chartYAxisWidth + 16 + chartData.length * MIN_SESSION_SLOT;
  const chartNeedsScroll = chartBoxWidth > 0 && chartMinWidth > chartBoxWidth;
  // Width each session gets on the axis. When a one-line date ("31 Dec") won't
  // fit in that width with a small gap, the date is stacked over two lines
  // (day, then month) so no chip stack is left without its label.
  const chartSlotWidth = chartNeedsScroll
    ? MIN_SESSION_SLOT
    : chartBoxWidth > 0 && chartData.length > 0
      ? Math.max(0, chartBoxWidth - chartYAxisWidth - (chartCompact ? 8 : 16)) / chartData.length
      : 0;
  // Widest one-line date is about 3.2em; 3.4em plus a 6px gap is the cutoff.
  const chartStackedLabels = chartSlotWidth < chartTickFont * 3.4 + 6;

  const headline = useMemo(() => [
    {
      label: "Total Pot",
      value: formatCurrency(totalVolume),
      icon: Coins,
      color: "text-cyan-400",
    },
    {
      label: "Avg Pot",
      value: formatCurrency(avgPot),
      icon: Activity,
      color: "text-[#39FF14]",
    },
    {
      // Replaces "Total Buy-ins", which always equalled Total Volume.
      label: "Avg Players",
      value: avgPlayers.toFixed(1),
      suffix: "/ game",
      icon: Users,
      color: "text-yellow-400",
    },
    {
      label: "Food Spend",
      value: formatCurrency(totalFood),
      icon: Pizza,
      color: "text-orange-400",
    },
  ], [totalVolume, avgPot, avgPlayers, totalFood]);

  return (
    // CSS entrance (`rise-in`) so it plays before the JavaScript loads.
    <main
      className="rise-in flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        <BackLink fallbackHref="/" fallbackLabel="Dashboard" />

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/20 shrink-0">
            <Coins className="text-cyan-400" size={22} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Pot Breakdown
            </h1>
            <p className="text-white/50 text-base mt-2">
              How much money has flowed across {sessionCount} sessions.
            </p>
          </div>
        </div>

        {!loaded ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="bg-white/5 border border-white/10 rounded-xl h-[60px] animate-pulse" />
              ))}
            </div>
            <div className="bg-white/5 border border-white/10 rounded-2xl h-[320px] animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="bg-white/5 border border-white/10 rounded-2xl h-[104px] animate-pulse" />
              <div className="bg-white/5 border border-white/10 rounded-2xl h-[104px] animate-pulse" />
            </div>
            <div className="bg-white/5 border border-white/10 rounded-2xl h-[240px] animate-pulse" />
          </div>
        ) : (
          <>
        {/* Headline metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
          {headline.map((m) => (
            <div
              key={m.label}
              className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl p-2 sm:p-3 flex items-center gap-2 sm:gap-3"
            >
              <div className="p-1.5 sm:p-2 rounded-lg bg-black/30 border border-white/5 shrink-0">
                <m.icon className={`${m.color} w-3.5 h-3.5 sm:w-4 sm:h-4`} size={16} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold tracking-widest uppercase text-white/40">
                  {m.label}
                </p>
                <p className="text-base sm:text-lg md:text-xl font-black text-white truncate tabular-nums">
                  <CountUpNumber text={m.value} />
                  {m.suffix ? (
                    <span className="ml-1 text-xs font-bold text-white/40 tracking-wider">
                      {m.suffix}
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Pot per session bar chart */}
        <section
          aria-label="Pot size per session"
          className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5"
        >
          <div className="flex items-end justify-between mb-3 gap-3">
            <div>
              <h2 className="text-base md:text-lg font-black tracking-widest uppercase">
                Pot Size Per Session
              </h2>
              <p className="text-sm text-white/40 mt-1">
                <span className="pointer-coarse:hidden">Click</span>
                <span className="hidden pointer-coarse:inline">Tap</span>
                {" "}a bar to open that session.
              </p>
            </div>
            <Link
              href="/games"
              className="inline-flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50 hover:text-[#39FF14] transition-colors"
            >
              All sessions
              <ChevronRight size={12} aria-hidden="true" />
            </Link>
          </div>
          {/* Concise screen-reader stand-in for the bar shapes a sighted user
              scans at a glance (the `aria-label` on the <section> above only
              names the region, it doesn't describe the data). */}
          <p className="sr-only">
            {`Bar chart of the pot size for each of ${sessionCount} session${sessionCount === 1 ? "" : "s"}, oldest to newest, from ${formatCurrency(smallestGame.totalPot)} to ${formatCurrency(biggestGame.totalPot)}, averaging ${formatCurrency(avgPot)} per session.`}
          </p>
          {/* Fits the card width (oldest → newest). Only when there are too
              many sessions for ~22px bars does it scroll, and then it shows
              an edge fade plus a "Swipe →" pill until the end is reached. */}
          <div ref={chartBoxRef} className="relative h-[260px]">
            {isMounted && (chartBoxWidth > 0 || typeof ResizeObserver === "undefined") ? (
              <div
                className={
                  chartNeedsScroll
                    ? "h-full overflow-x-auto overflow-y-hidden overscroll-x-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    : "h-full"
                }
                onScroll={
                  chartNeedsScroll
                    ? (e) => {
                        const el = e.currentTarget;
                        setChartScrolledToEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
                      }
                    : undefined
                }
              >
                <div className="h-full" style={chartNeedsScroll ? { width: chartMinWidth } : undefined}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      // Chips drop in from above the plot; don't clip them.
                      style={{ overflow: "visible" }}
                      margin={{ top: 12, right: chartCompact ? 8 : 16, bottom: 0, left: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                      <XAxis
                        dataKey="id"
                        stroke="#ffffff40"
                        fontSize={chartTickFont}
                        // Every session gets its label: Recharts' own
                        // thinning (preserveStartEnd) silently dropped some,
                        // so the custom tick below draws all of them, stacked
                        // over two lines when a one-line date won't fit.
                        interval={0}
                        tick={(props: { x: number | string; y: number | string; payload: { value: unknown } }) => {
                          const row = chartMeta.get(String(props.payload.value));
                          const lines =
                            chartStackedLabels && row?.monthLabel
                              ? [row.dayLabel, row.monthLabel]
                              : [row?.short ?? ""];
                          return (
                            <g transform={`translate(${props.x},${props.y})`}>
                              {lines.map((text, i) => (
                                <text
                                  key={i}
                                  dy={12 + 13 * i}
                                  textAnchor="middle"
                                  fill="#ffffff80"
                                  fontSize={chartTickFont}
                                >
                                  {text}
                                </text>
                              ))}
                              {multiYear && row?.year ? (
                                <text dy={12 + 13 * lines.length} textAnchor="middle" fill="#ffffff59" fontSize={10}>
                                  {row.year}
                                </text>
                              ) : null}
                            </g>
                          );
                        }}
                        height={chartStackedLabels ? (multiYear ? 48 : 34) : multiYear ? 38 : 30}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        stroke="#ffffff40"
                        tick={{ fill: "#ffffff80", fontSize: chartTickFont }}
                        tickFormatter={(val: number) => `£${val}`}
                        axisLine={false}
                        tickLine={false}
                        dx={chartCompact ? -2 : -6}
                        width={chartYAxisWidth}
                        domain={[0, potAxisMax]}
                        ticks={potAxisTicks}
                        interval={0}
                      />
                      <Tooltip
                        cursor={{ fill: "rgba(34,211,238,0.08)" }}
                        contentStyle={{
                          backgroundColor: "rgba(14,17,23,0.95)",
                          border: "1px solid rgba(255,255,255,0.15)",
                          borderRadius: "12px",
                          backdropFilter: "blur(8px)",
                          color: "#FAFAFA",
                        }}
                        labelStyle={{ color: "#FAFAFA", fontWeight: 700 }}
                        labelFormatter={(id) => chartMeta.get(String(id))?.full ?? String(id)}
                        formatter={(value) => [formatCurrency(Number(value)), "Pot"]}
                      />
                      <Bar
                        dataKey="pot"
                        shape={
                          <ChipStackShape
                            valueKey="pot"
                            idKey="id"
                            // A long history means lots of chips; thicker ones
                            // keep the drawing light on a phone.
                            chipThickness={chartData.length > 40 ? 7 : 5}
                            palette={(row) => (row.id === biggestGame?.id ? BIGGEST_POT_CHIPS : POT_CHIPS)}
                          />
                        }
                        isAnimationActive={false}
                        className="cursor-pointer"
                        onClick={(bar) => {
                          const id = (bar?.payload as { id?: string } | undefined)?.id;
                          if (id) router.push(`/games/history/${id}`);
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-white/50 font-bold">
                LOADING...
              </div>
            )}
            {chartNeedsScroll ? (
              <>
                <div
                  aria-hidden
                  className={`pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#0E1117] via-[#0E1117]/70 to-transparent transition-opacity duration-300 ${
                    chartScrolledToEnd ? "opacity-0" : "opacity-100"
                  }`}
                />
                <div
                  aria-hidden
                  className={`pointer-events-none absolute top-0 right-1 inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-[#0E1117]/85 backdrop-blur px-2 py-0.5 text-xs font-bold tracking-widest uppercase text-cyan-300/90 transition-opacity duration-300 ${
                    chartScrolledToEnd ? "opacity-0" : "opacity-100"
                  }`}
                >
                  <span className="pointer-fine:hidden">Swipe</span>
                  <span className="hidden pointer-fine:inline">Scroll</span>
                  <ArrowRight size={10} />
                </div>
              </>
            ) : null}
          </div>
        </section>

        {/* Highlights row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Link
            href={`/games/history/${biggestGame.id}`}
            className="bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/40 rounded-2xl p-5 flex items-center gap-4 group transition-all"
          >
            <div className="p-3 rounded-xl bg-[#39FF14]/10 border border-[#39FF14]/20 shrink-0">
              <Crown className="text-[#39FF14]" size={22} aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold tracking-widest uppercase text-white/40">
                Biggest Pot
              </p>
              <p className="text-2xl font-black text-[#39FF14] tabular-nums">
                <CountUpNumber text={formatCurrency(biggestGame.totalPot)} />
              </p>
              <p className="text-sm text-white/50 flex items-center gap-1 mt-0.5">
                <Calendar size={12} className="text-[#39FF14]/60" aria-hidden="true" />
                {biggestGame.date} · {withGuests(biggestGame).players.length}p
              </p>
            </div>
            <ChevronRight
              size={18}
              className="text-white/20 group-hover:text-[#39FF14] transition-colors shrink-0"
              aria-hidden="true"
            />
          </Link>

          <Link
            href={`/games/history/${smallestGame.id}`}
            className="bg-white/5 backdrop-blur-xl border border-white/10 hover:border-white/30 rounded-2xl p-5 flex items-center gap-4 group transition-all"
          >
            <div className="p-3 rounded-xl bg-white/5 border border-white/10 shrink-0">
              <TrendingDown className="text-white/60" size={22} aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold tracking-widest uppercase text-white/40">
                Smallest Pot
              </p>
              <p className="text-2xl font-black text-white/80 tabular-nums">
                <CountUpNumber text={formatCurrency(smallestGame.totalPot)} />
              </p>
              <p className="text-sm text-white/50 flex items-center gap-1 mt-0.5">
                <Calendar size={12} className="text-white/40" aria-hidden="true" />
                {smallestGame.date} · {withGuests(smallestGame).players.length}p
              </p>
            </div>
            <ChevronRight
              size={18}
              className="text-white/20 group-hover:text-white/60 transition-colors shrink-0"
              aria-hidden="true"
            />
          </Link>
        </div>

        {/* Hall of Records (F9): biggest pot, longest game, biggest single-night win */}
        <section aria-label="Hall of Records" className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-4">
            <Trophy className="text-yellow-400" size={18} aria-hidden="true" />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">
              Hall of Records
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              href={`/games/history/${biggestGame.id}`}
              className="rounded-xl bg-black/20 border border-white/10 hover:border-[#39FF14]/40 p-4 flex flex-col gap-1 transition-colors group"
            >
              <span className="flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase text-white/40">
                <Coins size={13} className="text-[#39FF14]" aria-hidden="true" />
                Biggest Pot
              </span>
              <span className="text-xl font-black text-[#39FF14] tabular-nums">
                <CountUpNumber text={formatCurrency(biggestGame.totalPot)} />
              </span>
              <span className="text-xs text-white/40 group-hover:text-white/60 transition-colors">
                {biggestGame.date}
              </span>
            </Link>

            {longestGame ? (
              <Link
                href={`/games/history/${longestGame.game.id}`}
                className="rounded-xl bg-black/20 border border-white/10 hover:border-cyan-400/40 p-4 flex flex-col gap-1 transition-colors group"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase text-white/40">
                  <Clock size={13} className="text-cyan-400" aria-hidden="true" />
                  Longest Game
                </span>
                <span className="text-xl font-black text-cyan-400 tabular-nums">
                  {longestGame.game.duration}
                </span>
                <span className="text-xs text-white/40 group-hover:text-white/60 transition-colors">
                  {longestGame.game.date}
                </span>
              </Link>
            ) : (
              <div className="rounded-xl bg-black/20 border border-white/10 p-4 flex flex-col gap-1">
                <span className="flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase text-white/40">
                  <Clock size={13} className="text-cyan-400" aria-hidden="true" />
                  Longest Game
                </span>
                <span className="text-xl font-black text-white/30">—</span>
              </div>
            )}

            {biggestSingleWin ? (
              <Link
                href={`/games/history/${biggestSingleWin.game.id}`}
                className="rounded-xl bg-black/20 border border-white/10 hover:border-orange-400/40 p-4 flex flex-col gap-1 transition-colors group"
              >
                <span className="flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase text-white/40">
                  <Flame size={13} className="text-orange-400" aria-hidden="true" />
                  Biggest Single-Night Win
                </span>
                <span className="text-xl font-black text-orange-400 tabular-nums">
                  <CountUpNumber text={formatCurrency(biggestSingleWin.net, true)} />
                </span>
                <span className="text-xs text-white/40 group-hover:text-white/60 transition-colors">
                  {biggestSingleWin.player} · {biggestSingleWin.game.date}
                </span>
              </Link>
            ) : (
              <div className="rounded-xl bg-black/20 border border-white/10 p-4 flex flex-col gap-1">
                <span className="flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase text-white/40">
                  <Flame size={13} className="text-orange-400" aria-hidden="true" />
                  Biggest Single-Night Win
                </span>
                <span className="text-xl font-black text-white/30">—</span>
              </div>
            )}
          </div>
        </section>

        {/* Volume per player */}
        <section
          aria-label="Volume per player"
          className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl"
        >
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/10">
            <div className="flex items-center gap-3">
              <Users className="text-yellow-400" size={18} aria-hidden="true" />
              <h2 className="text-base md:text-lg font-black tracking-widest uppercase">
                Volume by Player
              </h2>
            </div>
            <span className="text-xs text-white/50 font-mono uppercase tracking-widest">
              Lifetime buy-ins
            </span>
          </div>
          <ul className="divide-y divide-white/5">
            {playerVolume.map((p) => {
              const pct =
                totalBuyIns > 0 ? Math.round((p.buyIn / totalBuyIns) * 100) : 0;
              return (
                <li key={p.name}>
                  <Link
                    href={`/profile/${encodeURIComponent(p.name.toLowerCase().replace(/ /g, "-"))}`}
                    className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-5 py-3 hover:bg-white/5 transition-colors min-h-[56px] group"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-base text-white/90 truncate group-hover:text-[#39FF14] transition-colors">
                        {p.name}
                      </p>
                      <div className="mt-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#39FF14] to-cyan-400 rounded-full"
                          style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                        />
                      </div>
                    </div>
                    <span className="font-black text-base text-cyan-400 tabular-nums">
                      {formatCurrency(p.buyIn)}
                    </span>
                    <span className="text-xs font-bold text-white/40 tabular-nums w-10 text-right">
                      {pct}%
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Footer hint */}
        <div className="flex items-center gap-2 text-xs text-white/50 font-bold tracking-widest uppercase">
          <TrendingUp size={12} className="text-[#39FF14]/60" aria-hidden="true" />
          Volume = sum of pot sizes across {sessionCount} sessions.
        </div>
          </>
        )}
      </div>
    </main>
  );
}
