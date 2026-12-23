"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  TrendingUp,
  ChevronRight,
  Users,
  ArrowRight,
  Trophy,
  Clock,
  Flame,
  Lock,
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
import { useState, useEffect, useMemo, useCallback, type CSSProperties, type ComponentType, type ReactNode } from "react";
import { useIsMounted } from "@/lib/use-hydration";
import { type HistoricalGame } from "@/lib/historical-games";
import { compareGamesNewestFirst, setGameStoreCache } from "@/lib/game-store";
import { aliasMapFromPairs, applyAliasesToGames } from "@/lib/player-aliases";
import { formatCurrency, formatGameDate, parseGameDate, parseDurationMinutes } from "@/lib/format";
import CountUpNumber from "@/components/CountUpNumber";
import StatTile from "@/components/StatTile";
import PotBucket from "@/components/icons/PotBucket";
import PotBucketFull from "@/components/icons/PotBucketFull";
import { niceAxis } from "@/components/LifetimeProfitChart";
import { ChipStackShape, type ChipPalette } from "@/components/ChipStackShape";
import BackLink from "@/components/BackLink";
import { withGuests } from "@/lib/guests";
import { seatsPicture } from "@/lib/pictures";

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
  const chartTickFont = chartCompact ? 12 : 13;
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
      label: "Total pot",
      value: formatCurrency(totalVolume),
      caption: `across ${sessionCount} night${sessionCount === 1 ? "" : "s"}`,
      picture: "safe" as const,
      hue: "cyan" as const,
    },
    {
      label: "Average pot",
      value: formatCurrency(avgPot),
      caption: "per night",
      picture: "heap" as const,
      hue: "cyan" as const,
    },
    {
      // Replaces "Total Buy-ins", which always equalled Total Volume.
      label: "Seats filled",
      value: avgPlayers.toFixed(1),
      caption: "on average",
      picture: seatsPicture(avgPlayers),
      hue: "violet" as const,
    },
    {
      label: "Food bill",
      value: formatCurrency(totalFood),
      caption: sessionCount > 0 ? `${formatCurrency(totalFood / sessionCount)} a night` : "none yet",
      picture: "pizza" as const,
      hue: "pink" as const,
    },
  ], [totalVolume, avgPot, avgPlayers, totalFood, sessionCount]);

  return (
    // CSS entrance (`rise-in`) so it plays before the JavaScript loads.
    <main
      className="rise-in flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(ellipse_at_top,_rgba(34,211,238,0.07)_0%,_rgba(57,255,20,0.03)_35%,_rgba(14,17,23,1)_65%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-4">
        <BackLink fallbackHref="/" fallbackLabel="Home" />

        {/* Header: a vault-dial badge over the ledger title */}
        <header className="flex items-center gap-3.5">
          <div className="relative shrink-0 grid place-items-center w-14 h-14 md:w-16 md:h-16 rounded-full border border-cyan-400/40 bg-[radial-gradient(circle_at_32%_28%,rgba(34,211,238,0.28),rgba(14,17,23,0.92)_72%)] shadow-[0_0_26px_rgba(34,211,238,0.22),inset_0_0_14px_rgba(34,211,238,0.14)]">
            <span aria-hidden className="absolute inset-[5px] rounded-full border border-dashed border-cyan-300/30" />
            {/* Dial notches at 12, 3, 6 and 9 o'clock */}
            <span aria-hidden className="absolute top-[3px] left-1/2 -translate-x-1/2 w-0.5 h-1.5 rounded-full bg-cyan-300/70" />
            <span aria-hidden className="absolute bottom-[3px] left-1/2 -translate-x-1/2 w-0.5 h-1.5 rounded-full bg-cyan-300/40" />
            <span aria-hidden className="absolute left-[3px] top-1/2 -translate-y-1/2 h-0.5 w-1.5 rounded-full bg-cyan-300/40" />
            <span aria-hidden className="absolute right-[3px] top-1/2 -translate-y-1/2 h-0.5 w-1.5 rounded-full bg-cyan-300/40" />
            <PotBucket className="relative text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.6)]" size={24} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-xs font-bold tracking-[0.2em] uppercase text-cyan-300/70">
              The Vault · Money Ledger
            </p>
            <h1 className="mt-1 text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Pot Breakdown
            </h1>
            <p className="text-white/60 text-sm md:text-base mt-1.5">
              How much money has changed hands over {sessionCount} night{sessionCount === 1 ? "" : "s"}.
            </p>
          </div>
        </header>

        {!loaded ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="bg-cyan-400/[0.04] border border-cyan-400/15 rounded-2xl h-[88px] animate-pulse" />
              ))}
            </div>
            <div className="bg-cyan-400/[0.04] border border-cyan-400/15 rounded-2xl h-[320px] animate-pulse" />
            <div className="grid grid-cols-2 gap-2 md:gap-3">
              <div className="bg-cyan-400/[0.04] border border-cyan-400/15 rounded-2xl h-[104px] animate-pulse" />
              <div className="bg-cyan-400/[0.04] border border-cyan-400/15 rounded-2xl h-[104px] animate-pulse" />
            </div>
            <div className="bg-cyan-400/[0.04] border border-cyan-400/15 rounded-2xl h-[240px] animate-pulse" />
          </div>
        ) : (
          <>
        {/* Headline metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
          {headline.map((m) => (
            <StatTile key={m.label} label={m.label} value={m.value} caption={m.caption} picture={m.picture} hue={m.hue} />
          ))}
        </div>

        {/* Pot per session bar chart — the "till roll" */}
        <section
          aria-label="Pot size per night"
          className={`${LEDGER_CARD} rise-in p-4 md:p-5`}
          style={{ "--rise-delay": "80ms" } as CSSProperties}
        >
          <LedgerSheen />
          <div className="relative flex items-end justify-between mb-3 gap-3">
            <LedgerHeading
              entry="01"
              title="Pot Size Per Night"
              icon={<PotBucket size={15} className="text-cyan-300" aria-hidden="true" />}
              subtitle={
                <>
                  <span className="pointer-coarse:hidden">Click</span>
                  <span className="hidden pointer-coarse:inline">Tap</span>
                  {" "}a stack to open that night.
                </>
              }
            />
            <Link
              href="/games"
              className="shrink-0 inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-xs font-bold tracking-wider uppercase text-white/65 hover:text-[#39FF14] hover:border-[#39FF14]/40 hover:shadow-[0_0_14px_rgba(57,255,20,0.25)] transition-[color,border-color,box-shadow]"
            >
              All nights
              <ChevronRight size={12} aria-hidden="true" />
            </Link>
          </div>
          {/* Concise screen-reader stand-in for the bar shapes a sighted user
              scans at a glance (the `aria-label` on the <section> above only
              names the region, it doesn't describe the data). */}
          <p className="sr-only">
            {`Bar chart of the pot size for each of ${sessionCount} night${sessionCount === 1 ? "" : "s"}, oldest to newest, from ${formatCurrency(smallestGame.totalPot)} to ${formatCurrency(biggestGame.totalPot)}, averaging ${formatCurrency(avgPot)} per night.`}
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
                                <text dy={12 + 13 * lines.length} textAnchor="middle" fill="#ffffff80" fontSize={12}>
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
                          backgroundColor: "rgba(10,14,20,0.95)",
                          border: "1px solid rgba(34,211,238,0.35)",
                          borderRadius: "12px",
                          backdropFilter: "blur(8px)",
                          boxShadow: "0 0 18px rgba(34,211,238,0.18)",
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
                            chipThickness={chartData.length > 40 ? 9 : 7}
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
              <div className="w-full h-full flex items-center justify-center font-mono text-xs font-bold tracking-[0.3em] uppercase text-cyan-300/50">
                Counting the till…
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
                  className={`pointer-events-none absolute top-0 right-1 inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-[#0E1117]/85 backdrop-blur px-2 py-0.5 font-mono text-xs font-bold tracking-[0.12em] uppercase text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.25)] transition-opacity duration-300 ${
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
          {/* Legend: what the two chip colours mean */}
          <div className="relative mt-3 pt-3 border-t border-dashed border-white/10 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs font-bold tracking-wider uppercase text-white/60">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.7)]" />
              One night&apos;s pot
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden className="w-2.5 h-2.5 rounded-full bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.7)]" />
              Biggest ever
            </span>
          </div>
        </section>

        {/* Highlights row */}
        <div className="grid grid-cols-2 gap-2 md:gap-3">
          <StatTile
            label="Biggest pot"
            value={formatCurrency(biggestGame.totalPot)}
            caption={`${biggestGame.date}, ${withGuests(biggestGame).players.length} players`}
            picture="summit"
            hue="orange"
            href={`/games/history/${biggestGame.id}`}
          />
          <StatTile
            label="Smallest pot"
            value={formatCurrency(smallestGame.totalPot)}
            caption={`${smallestGame.date}, ${withGuests(smallestGame).players.length} players`}
            picture="moth"
            hue="slate"
            href={`/games/history/${smallestGame.id}`}
          />
        </div>

        {/* Hall of Records (F9): biggest pot, longest game, biggest single-night win,
            drawn as a row of safe-deposit boxes */}
        <section
          aria-label="Hall of Records"
          className={`${LEDGER_CARD} rise-in p-4 md:p-5`}
          style={{ "--rise-delay": "140ms" } as CSSProperties}
        >
          <LedgerSheen />
          <div className="relative mb-4">
            <LedgerHeading
              entry="02"
              title="Hall of Records"
              icon={<Trophy size={15} className="text-yellow-400" aria-hidden="true" />}
              subtitle="The all-time records, locked in the vault."
            />
          </div>
          <div className="relative grid grid-cols-1 sm:grid-cols-3 gap-3">
            <RecordBox
              box="01"
              color="#fb923c"
              label="Biggest Pot"
              icon={PotBucketFull}
              href={`/games/history/${biggestGame.id}`}
              value={<CountUpNumber text={formatCurrency(biggestGame.totalPot)} />}
              meta={biggestGame.date}
            />

            {longestGame ? (
              <RecordBox
                box="02"
                color="#22d3ee"
                label="Longest Night"
                icon={Clock}
                href={`/games/history/${longestGame.game.id}`}
                value={longestGame.game.duration}
                meta={longestGame.game.date}
              />
            ) : (
              <RecordBox box="02" color="#22d3ee" label="Longest Night" icon={Clock} />
            )}

            {biggestSingleWin ? (
              <RecordBox
                box="03"
                color="#39FF14"
                label="Biggest Single-Night Win"
                icon={Flame}
                href={`/games/history/${biggestSingleWin.game.id}`}
                value={<CountUpNumber text={formatCurrency(biggestSingleWin.net, true)} />}
                meta={`${biggestSingleWin.player} · ${biggestSingleWin.game.date}`}
              />
            ) : (
              <RecordBox box="03" color="#39FF14" label="Biggest Single-Night Win" icon={Flame} />
            )}
          </div>
        </section>

        {/* Volume per player, as a ruled ledger with a double-underlined total */}
        <section
          aria-label="Volume per player"
          className={`${LEDGER_CARD} rise-in`}
          style={{ "--rise-delay": "200ms" } as CSSProperties}
        >
          <LedgerSheen />
          <div className="relative flex items-end justify-between gap-3 px-4 md:px-5 pt-4 md:pt-5 pb-3">
            <LedgerHeading
              entry="03"
              title="Volume by Player"
              icon={<Users size={15} className="text-yellow-400" aria-hidden="true" />}
              subtitle="Lifetime buy-ins, biggest first."
            />
          </div>
          {/* Column headings */}
          <div
            aria-hidden
            className="relative grid grid-cols-[1.5rem_1fr_4.75rem_2.25rem] md:grid-cols-[1.75rem_1fr_6.5rem_2.75rem] items-center gap-2.5 md:gap-3 px-4 md:px-5 py-1.5 border-y border-cyan-400/15 bg-cyan-400/[0.04] font-mono text-xs font-bold tracking-[0.12em] uppercase text-cyan-200/50"
          >
            <span>#</span>
            <span>Player</span>
            <span className="text-right">Buy-ins</span>
            <span className="text-right">Share</span>
          </div>
          <ul className="relative divide-y divide-white/[0.06]">
            {playerVolume.map((p, i) => {
              const pct =
                totalBuyIns > 0 ? Math.round((p.buyIn / totalBuyIns) * 100) : 0;
              const top = i === 0;
              return (
                <li
                  key={p.name}
                  className="rise-in odd:bg-white/[0.015]"
                  style={{ "--rise-delay": `${240 + Math.min(i, 12) * 35}ms` } as CSSProperties}
                >
                  <Link
                    href={`/profile/${encodeURIComponent(p.name.toLowerCase().replace(/ /g, "-"))}`}
                    className="grid grid-cols-[1.5rem_1fr_4.75rem_2.25rem] md:grid-cols-[1.75rem_1fr_6.5rem_2.75rem] items-center gap-2.5 md:gap-3 px-4 md:px-5 py-3 hover:bg-cyan-400/[0.05] transition-colors min-h-[56px] group"
                  >
                    <span
                      className={`font-mono text-xs font-bold tabular-nums ${
                        top ? "text-[#39FF14] [text-shadow:0_0_8px_rgba(57,255,20,0.6)]" : "text-white/50"
                      }`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-bold text-base text-white/90 group-hover:text-[#39FF14] transition-colors">
                        <span className="truncate">{p.name}</span>
                        {top ? (
                          <span className="hidden sm:inline shrink-0 rounded-full border border-[#39FF14]/40 bg-[#39FF14]/10 px-1.5 py-px font-mono text-xs font-bold tracking-wide uppercase text-[#39FF14]">
                            High roller
                          </span>
                        ) : null}
                      </p>
                      {/* Bar on a ruled track (a tick every 10%) */}
                      <div className="relative mt-1.5 h-2 rounded-full bg-white/[0.05] overflow-hidden">
                        <div
                          aria-hidden
                          className="absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(10%-1px),rgba(255,255,255,0.08)_calc(10%-1px),rgba(255,255,255,0.08)_10%)]"
                        />
                        <div
                          className="relative h-full rounded-full bg-gradient-to-r from-[#39FF14] to-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.5)]"
                          style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                        />
                      </div>
                    </div>
                    <span className="font-black text-sm md:text-base text-cyan-300 tabular-nums text-right">
                      {formatCurrency(p.buyIn)}
                    </span>
                    <span className="font-mono text-xs font-bold text-white/60 tabular-nums text-right">
                      {pct}%
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
          {/* Ledger total, accountant-style double underline */}
          <div className="relative grid grid-cols-[1.5rem_1fr_4.75rem_2.25rem] md:grid-cols-[1.75rem_1fr_6.5rem_2.75rem] items-center gap-2.5 md:gap-3 px-4 md:px-5 py-3 border-t border-cyan-400/25 bg-cyan-400/[0.04] rounded-b-2xl">
            <span aria-hidden className="font-mono text-xs text-cyan-300/60">Σ</span>
            <span className="font-mono text-xs font-bold tracking-[0.12em] uppercase text-white/60">
              Total bought in
            </span>
            <span className="font-black text-sm md:text-base text-white tabular-nums text-right border-b-[3px] border-double border-cyan-300/70 pb-0.5">
              {formatCurrency(totalBuyIns)}
            </span>
            <span className="font-mono text-xs font-bold text-white/60 tabular-nums text-right">100%</span>
          </div>
        </section>

        {/* Footer hint: the torn-off end of the till roll */}
        <div className="flex items-center gap-3 pt-1">
          <span aria-hidden className="h-px flex-1 border-t border-dashed border-white/15" />
          <span className="flex items-center gap-2 text-center font-mono text-xs text-white/60 font-bold tracking-wider uppercase">
            <TrendingUp size={12} className="shrink-0 text-[#39FF14]/60" aria-hidden="true" />
            Volume = sum of pot sizes across {sessionCount} {sessionCount === 1 ? "night" : "nights"}.
          </span>
          <span aria-hidden className="h-px flex-1 border-t border-dashed border-white/15" />
        </div>
          </>
        )}
      </div>
    </main>
  );
}

// Shared chrome for the page's three ledger sections: cyan-tinted glass.
// No overflow clipping, so the pot chart's chips can still drop in from above.
const LEDGER_CARD =
  "relative rounded-2xl border border-cyan-400/15 bg-[linear-gradient(180deg,rgba(34,211,238,0.06)_0%,rgba(255,255,255,0.03)_40%,rgba(255,255,255,0.02)_100%)] backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]";

/** A bright hairline along the top edge of a ledger card. Static. */
function LedgerSheen() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/60 to-transparent"
    />
  );
}

/** Section heading: a numbered ledger-entry tag over an icon + title. */
function LedgerHeading({
  entry,
  title,
  icon,
  subtitle,
}: {
  entry: string;
  title: string;
  icon: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="font-mono text-xs font-bold tracking-[0.2em] uppercase text-cyan-300/60">
        Ledger · {entry}
      </p>
      <h2 className="mt-1 flex items-center gap-2 text-base md:text-lg font-black tracking-widest uppercase leading-tight">
        <span className="grid place-items-center w-7 h-7 shrink-0 rounded-lg border border-white/10 bg-white/[0.04]">
          {icon}
        </span>
        {title}
      </h2>
      {subtitle ? <p className="text-sm text-white/55 mt-1.5">{subtitle}</p> : null}
    </div>
  );
}

/**
 * One Hall of Records entry, drawn as a safe-deposit box: a numbered plate,
 * corner rivets and a coloured dial. With an `href` it's an open box linking
 * to the game; without one it's a sealed box showing "—" (no record yet).
 */
function RecordBox({
  box,
  color,
  label,
  icon: Icon,
  href,
  value,
  meta,
}: {
  box: string;
  color: string;
  label: string;
  icon: ComponentType<{ size?: number; className?: string }>;
  href?: string;
  value?: ReactNode;
  meta?: ReactNode;
}) {
  const sealed = !href;
  const body = (
    <>
      {/* Corner rivets */}
      {["top-2 left-2", "top-2 right-2", "bottom-2 left-2", "bottom-2 right-2"].map((pos) => (
        <span
          key={pos}
          aria-hidden
          className={`absolute ${pos} w-1 h-1 rounded-full bg-white/20 shadow-[inset_0_0_1px_rgba(0,0,0,0.8)]`}
        />
      ))}
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-md border border-white/10 bg-black/40 px-1.5 py-0.5 font-mono text-xs font-bold tracking-[0.16em] text-white/60">
          BOX {box}
        </span>
        <span
          className="grid place-items-center w-8 h-8 rounded-full border bg-black/30 border-[color-mix(in_srgb,var(--box)_45%,transparent)] shadow-[0_0_12px_color-mix(in_srgb,var(--box)_25%,transparent)]"
        >
          {sealed ? (
            <Lock size={13} className="text-white/50" aria-hidden="true" />
          ) : (
            <Icon size={14} className="text-[var(--box)]" aria-hidden="true" />
          )}
        </span>
      </div>
      <span className="mt-3 text-xs font-bold tracking-widest uppercase text-white/60">{label}</span>
      {sealed ? (
        <span className="text-2xl font-black text-white/25 leading-tight">—</span>
      ) : (
        <span className="text-2xl font-black tabular-nums leading-tight text-[var(--box)] [text-shadow:0_0_16px_color-mix(in_srgb,var(--box)_45%,transparent)]">
          {value}
        </span>
      )}
      <span className="mt-2 pt-2 border-t border-dashed border-white/10 flex items-center justify-between gap-2 text-xs text-white/55 group-hover:text-white/65 transition-colors">
        <span className="truncate">{sealed ? "Sealed · no record yet" : meta}</span>
        {sealed ? null : (
          <ChevronRight
            size={13}
            className="shrink-0 text-white/50 group-hover:text-[var(--box)] group-hover:translate-x-0.5 transition-[color,transform]"
            aria-hidden="true"
          />
        )}
      </span>
    </>
  );
  const shell =
    "relative rounded-xl px-4 pt-3.5 pb-3 flex flex-col bg-[linear-gradient(160deg,rgba(255,255,255,0.05),rgba(0,0,0,0.25))]";
  const style = { "--box": color } as CSSProperties;
  if (sealed) {
    return (
      <div className={`${shell} border border-dashed border-white/15 opacity-80`} style={style}>
        {body}
      </div>
    );
  }
  return (
    <Link
      href={href}
      className={`${shell} group border border-[color-mix(in_srgb,var(--box)_28%,transparent)] hover:border-[color-mix(in_srgb,var(--box)_65%,transparent)] hover:shadow-[0_0_20px_color-mix(in_srgb,var(--box)_30%,transparent)] focus-visible:border-[color-mix(in_srgb,var(--box)_65%,transparent)] transition-[border-color,box-shadow]`}
      style={style}
    >
      {body}
    </Link>
  );
}
