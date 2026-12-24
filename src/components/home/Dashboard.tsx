"use client";

// The home dashboard. Shared numbers (games, avatars, who has an account)
// arrive as props from the server page (src/app/page.tsx), so they are in
// the HTML on first paint with no Supabase calls from the phone. So is what
// the next-game card starts from. Personal bits — the signed-in player's
// strip, the admin ledger, my own vote — still load in the browser, inside
// their own components.
//
// Section entrances use the CSS `rise-in` class rather than Framer Motion,
// so they play as soon as the HTML paints instead of waiting for the
// JavaScript. The chip-stack chart, superlatives drag-to-scroll and card
// hover effects are unchanged.

import { useEffect, useMemo, type CSSProperties } from "react";
import { useIsMounted } from "@/lib/use-hydration";
import AdminLedgerSummary from "@/components/AdminLedgerSummary";
import YearlyRecapBanner from "@/components/YearlyRecapBanner";
import QuarterWrapBanner from "@/components/QuarterWrapBanner";
import type { PointsNight } from "@/lib/points-night";
import { type HistoricalGame } from "@/lib/historical-games";
import { setGameStoreCache } from "@/lib/game-store";
import { aliasMapFromPairs, applyAliasesToGames, canonicalisePlayerName } from "@/lib/player-aliases";
import { getDeletedGameIds, getStoredPlayers } from "@/lib/local-store";
import HomeHero from "@/components/home/HomeHero";
import GameAlertsCard from "@/components/home/GameAlertsCard";
import BalanceChip from "@/components/home/BalanceChip";
import MyStatsStrip from "@/components/home/MyStatsStrip";
import HeadlineStats from "@/components/home/HeadlineStats";
import SuperlativesMarquee from "@/components/home/SuperlativesMarquee";
import LifetimeProfitPanel from "@/components/home/LifetimeProfitPanel";
import RecentSessionsPanel from "@/components/home/RecentSessionsPanel";
import SeasonRace from "@/components/home/SeasonRace";
import { useMyPlayerName } from "@/components/home/use-my-player-name";
import KeepSpace from "@/components/home/KeepSpace";
import { computeLifetimeStats, computeMetrics } from "@/components/home/lifetime-stats";
import { SignedInUserProvider } from "@/components/home/SignedInUserContext";
import { gameDateKey } from "@/lib/format";
import type { NextGameData } from "@/lib/next-game-data";

const GUTTER = "px-4 md:px-6 xl:px-12 shrink-0";

/** Staggered CSS entrance (see `.rise-in` in globals.css). */
export const rise = (delayMs: number): { className: string; style: CSSProperties } => ({
  className: "rise-in",
  style: { "--rise-delay": `${delayMs}ms` } as CSSProperties,
});

type Props = {
  /** Effective games, newest first, from the server cache. */
  initialGames: HistoricalGame[];
  /** When every points night was, as "2026-12-05". */
  pointsDates: string[];
  /** The last few points nights, newest first. */
  recentPointsNights: PointsNight[];
  /** Admin name merges as [alias, canonical] pairs; applied to every stat below. */
  aliasPairs: [string, string][];
  avatarMap: Record<string, string>;
  /** Player names that have an account (user_directory). */
  registeredNames: string[];
  /** What the next-game card starts from, or null if it couldn't be read. */
  nextGame: NextGameData | null;
  /** When the server rendered this (ISO), so the first client render matches. */
  renderedAt: string;
};

// Resolves the signed-in user once (SignedInUserProvider) and shares it with
// every personal-bits component below instead of each calling
// getSignedInUser()/subscribing to auth changes on its own (backlog D5).
// The provider wraps DashboardContent rather than this component itself,
// because DashboardContent is where `useMyPlayerName()` (and the other
// context consumers it renders) actually run.
export default function Dashboard(props: Props) {
  return (
    <SignedInUserProvider>
      <DashboardContent {...props} />
    </SignedInUserProvider>
  );
}

function DashboardContent({ initialGames, pointsDates, recentPointsNights, aliasPairs, avatarMap, registeredNames, nextGame, renderedAt }: Props) {
  const myPlayerName = useMyPlayerName();
  // False for the server render and the first (hydrating) client render, so
  // both match exactly; browser-only extras apply from the next render.
  const mounted = useIsMounted();

  // Same clock as the server until mounted, then the real time.
  const now = useMemo(() => (mounted ? new Date() : new Date(renderedAt)), [mounted, renderedAt]);

  // Legacy per-browser "deleted" list from before deletions were stored in
  // the database; empty for almost everyone.
  const rawGames = useMemo(() => {
    if (!mounted) return initialGames;
    const localDeleted = getDeletedGameIds();
    return localDeleted.size > 0 ? initialGames.filter((g) => !localDeleted.has(g.id)) : initialGames;
  }, [mounted, initialGames]);

  // Warm the browser-side games cache so other pages that still read it
  // (games list, history) open instantly. This gets the games with names as
  // written on the night: money screens read this cache and must not see
  // merged names.
  useEffect(() => {
    setGameStoreCache(rawGames);
  }, [rawGames]);

  // Everything on this page is a stat, so it uses the games with name merges
  // applied ("Tobby" and "Toby" are one player).
  const aliasMap = useMemo(() => aliasMapFromPairs(aliasPairs), [aliasPairs]);
  const games = useMemo(
    () => applyAliasesToGames(rawGames, aliasMap),
    [rawGames, aliasMap],
  );

  const nextGameStart = useMemo(() => (nextGame ? { data: nextGame, renderedAt } : null), [nextGame, renderedAt]);

  const lifetimeStats = useMemo(() => computeLifetimeStats(games), [games]);
  const metrics = useMemo(() => computeMetrics(lifetimeStats, games), [lifetimeStats, games]);

  const chartData = useMemo(() => {
    return lifetimeStats
      .map((p) => ({
        name: p.name,
        profit: p.netLifetime,
        magnitude: Math.abs(p.netLifetime),
      }))
      .sort((a, b) => b.profit - a.profit);
  }, [lifetimeStats]);

  const seedPlayerNamesLower = useMemo(() => {
    return new Set(games.flatMap((g) => g.players.map((p) => p.name.toLowerCase())));
  }, [games]);

  // Extra players that exist on /players but aren't in game history — fresh
  // signups (from the server) and, after mount, locally-added test accounts.
  const registeredExtra = useMemo(() => {
    const extra = new Set<string>();
    registeredNames.forEach((n) => {
      const lower = n.toLowerCase();
      if (!seedPlayerNamesLower.has(lower)) extra.add(lower);
    });
    return extra;
  }, [registeredNames, seedPlayerNamesLower]);
  const localExtraCount = useMemo(() => {
    if (!mounted) return 0;
    let count = 0;
    getStoredPlayers().forEach((p) => {
      const lower = p.name.toLowerCase();
      if (!seedPlayerNamesLower.has(lower) && !registeredExtra.has(lower)) count++;
    });
    return count;
  }, [mounted, seedPlayerNamesLower, registeredExtra]);

  const totalPlayerCount = seedPlayerNamesLower.size + registeredExtra.size + localExtraCount;

  return (
    <main className="flex-1 flex flex-col md:min-h-0 md:overflow-y-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.08)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA]">
      <h1 className="sr-only">Poker Tracker</h1>
      {/* 1. Happening now / next — live game, next date, or open poll. Also
          replaces the old LiveWatchBanner and PollBanner (same data). */}
      <div className={`${GUTTER} pt-3 pb-2 ${rise(0).className}`} style={rise(0).style}>
        <HomeHero playedThrough={gameDateKey(rawGames[0]?.date)} start={nextGameStart} renderedAt={renderedAt} />
      </div>

      {/* Admin-only outstanding-balance summary — self-suppresses. */}
      <div className={GUTTER}>
        <KeepSpace id="ledger">
          <AdminLedgerSummary games={rawGames} />
        </KeepSpace>
      </div>

      {/* Quarterly "Season Wrap" banner — self-suppresses once opened or
          outside its window. Shown above the yearly one since it's the more
          recent, narrower event. */}
      <div className={GUTTER}>
        <QuarterWrapBanner games={games} now={now} />
      </div>

      {/* Yearly recap banner — self-suppresses outside its windows. */}
      <div className={GUTTER}>
        <YearlyRecapBanner games={games} now={now} />
      </div>

      <div className={GUTTER}>
        <KeepSpace id="mine">
          {/* 2. One-time "turn on game alerts" nudge — same signed-in check as
              the stats strip below; self-suppresses once on/denied/dismissed. */}
          {myPlayerName && (
            <div className={`pb-2 empty:hidden ${rise(80).className}`} style={rise(80).style}>
              <GameAlertsCard />
            </div>
          )}

          {/* "You owe X" / "X owes you" chip — self-suppresses while loading,
              on a failed load, or when square (same rule as AccountBalance). */}
          {myPlayerName && (
            <div className={`pb-2 empty:hidden ${rise(100).className}`} style={rise(100).style}>
              <BalanceChip />
            </div>
          )}

          {/* Signed-in player's quick stats (hidden unless linked). */}
          {myPlayerName && (
            <div className={`pb-2 empty:hidden ${rise(120).className}`} style={rise(120).style}>
              <MyStatsStrip playerName={canonicalisePlayerName(myPlayerName, aliasMap)} games={games} stats={lifetimeStats} />
            </div>
          )}
        </KeepSpace>
      </div>

      {/* Current quarter's top three. */}
      <div className={`${GUTTER} pb-2 ${rise(120).className}`} style={rise(120).style}>
        <SeasonRace games={games} now={now} />
      </div>

      {/* 3. Headline metric cards + superlatives carousel. */}
      <HeadlineStats
        games={games}
        pointsDates={pointsDates}
        loaded
        playersLoaded
        totalPlayerCount={totalPlayerCount}
        riseDelayMs={240}
      />
      <div className="relative shrink-0">
        <SuperlativesMarquee metrics={metrics} loaded avatarMap={avatarMap} />
      </div>

      {/* 4. Lifetime profit chart + recent sessions. The recent panel
          surfaces from `lg`; stacks below the chart on mobile. On a big
          screen they fill what's left; on a laptop they keep a readable
          height and the page scrolls (they used to be squashed flat). */}
      <div className="md:shrink-0 md:grow md:min-h-[560px] px-4 md:px-6 xl:px-12 pb-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(320px,28rem)] gap-3">
        <LifetimeProfitPanel players={chartData} loaded riseDelayMs={360} />
        <RecentSessionsPanel
          games={games}
          pointsNights={recentPointsNights}
          loaded
          avatarsLoading={false}
          avatarMap={avatarMap}
          riseDelayMs={480}
        />
      </div>
    </main>
  );
}
