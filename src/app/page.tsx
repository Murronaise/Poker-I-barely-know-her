"use client";

import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { useReducedMotion, motion } from "framer-motion";
import type { Variants } from "framer-motion";
import AdminLedgerSummary from "@/components/AdminLedgerSummary";
import YearlyRecapBanner from "@/components/YearlyRecapBanner";
import { type HistoricalGame } from "@/lib/historical-games";
import { getEffectiveHistoricalGames, fetchEffectiveGames, hasGameStoreCache } from "@/lib/game-store";
import { getStoredPlayers } from "@/lib/local-store";
import { loadRegisteredPlayers } from "@/lib/registered-players";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchPlayerAvatars } from "@/lib/player-avatars";
import HomeHero from "@/components/home/HomeHero";
import MyStatsStrip from "@/components/home/MyStatsStrip";
import HeadlineStats from "@/components/home/HeadlineStats";
import SuperlativesMarquee from "@/components/home/SuperlativesMarquee";
import LifetimeProfitPanel from "@/components/home/LifetimeProfitPanel";
import RecentSessionsPanel from "@/components/home/RecentSessionsPanel";
import SeasonRace from "@/components/home/SeasonRace";
import { useMyPlayerName } from "@/components/home/use-my-player-name";
import { computeLifetimeStats, computeMetrics } from "@/components/home/lifetime-stats";

const pageVariants: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.12 } },
};

const sectionVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: "easeOut" } },
};

const GUTTER = "px-4 md:px-6 xl:px-12 shrink-0";

export default function Dashboard() {
  // Seed from the warm cache on revisits so the dashboard renders instantly
  // with correct data; on a cold first load start empty + skeleton until the
  // fetch resolves, so we never paint the hardcoded-seed numbers (and the
  // chip chart only drops once, with the real data).
  const [games, setGames] = useState<HistoricalGame[]>(() =>
    hasGameStoreCache() ? getEffectiveHistoricalGames() : [],
  );
  const [loaded, setLoaded] = useState<boolean>(() => hasGameStoreCache());
  const [avatarMap, setAvatarMap] = useState<Record<string, string>>({});
  const [avatarsLoading, setAvatarsLoading] = useState(true);
  const reduceMotion = useReducedMotion();
  const myPlayerName = useMyPlayerName();

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    fetchEffectiveGames(sb)
      .then((res) => {
        if (!cancelled) setGames(res);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function fetchDashboardData() {
      try {
        const { data: playersData } = await fetchPlayerAvatars(supabase);
        if (cancelled) return;
        if (playersData) {
          const map: Record<string, string> = {};
          playersData.forEach((p: { name: string; avatar_url?: string | null }) => {
            if (p.avatar_url) map[p.name] = p.avatar_url;
          });
          setAvatarMap(map);
        }
      } catch {
        // Stub client / network failure — fall back to placeholder avatars.
      } finally {
        if (!cancelled) setAvatarsLoading(false);
      }
    }
    fetchDashboardData();
    return () => {
      cancelled = true;
    };
  }, []);

  const lifetimeStats = useMemo(() => computeLifetimeStats(games), [games]);
  const metrics = useMemo(() => computeMetrics(lifetimeStats), [lifetimeStats]);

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

  // Extra players that exist on /players but aren't in seed history — fresh
  // signups (Supabase `users` table) and locally-added test accounts.
  // Waits for the games to load first so the count is computed once against
  // the real seed roster (not an empty one), then flags itself done.
  const [extraPlayerCount, setExtraPlayerCount] = useState(0);
  const [extraPlayersLoaded, setExtraPlayersLoaded] = useState(false);
  useEffect(() => {
    if (!loaded) return;
    let cancelled = false;
    (async () => {
      try {
        const sb = createSupabaseBrowserClient();
        const registered = await loadRegisteredPlayers(sb);
        if (cancelled) return;
        const extraNames = new Set<string>();
        registered.forEach((_displayName, lower) => {
          if (!seedPlayerNamesLower.has(lower)) extraNames.add(lower);
        });
        getStoredPlayers().forEach((p) => {
          const lower = p.name.toLowerCase();
          if (!seedPlayerNamesLower.has(lower)) extraNames.add(lower);
        });
        setExtraPlayerCount(extraNames.size);
      } catch {
        // Offline or RLS failure: fall back to the seed roster count.
      } finally {
        if (!cancelled) setExtraPlayersLoaded(true);
      }
    })();
    return () => { cancelled = true; };
  }, [loaded, seedPlayerNamesLower]);

  const playersLoaded = loaded && extraPlayersLoaded;
  const totalPlayerCount = seedPlayerNamesLower.size + extraPlayerCount;

  // With `prefers-reduced-motion`, skip the staggered page-level entrance.
  const motionInitial = reduceMotion ? false : "hidden";

  return (
    <motion.div
      variants={pageVariants}
      initial={motionInitial}
      animate="show"
      className="flex-1 flex flex-col md:min-h-0 md:overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.08)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA]"
    >
      {/* 1. Happening now / next — live game, next date, or open poll. Also
          replaces the old LiveWatchBanner and PollBanner (same data). */}
      <motion.div variants={sectionVariants} className={`${GUTTER} pt-3 pb-2`}>
        <HomeHero />
      </motion.div>

      {/* Admin-only outstanding-balance summary — self-suppresses. */}
      <div className={GUTTER}>
        <AdminLedgerSummary games={games} />
      </div>

      {/* Yearly recap banner — self-suppresses outside its windows. */}
      <div className={GUTTER}>
        <YearlyRecapBanner games={games} />
      </div>

      {/* 2. Signed-in player's quick stats (hidden unless linked). */}
      {myPlayerName && loaded && (
        <motion.div variants={sectionVariants} className={`${GUTTER} pb-2`}>
          <MyStatsStrip playerName={myPlayerName} games={games} stats={lifetimeStats} />
        </motion.div>
      )}

      {/* Current quarter's top three. */}
      <motion.div variants={sectionVariants} className={`${GUTTER} pb-2`}>
        <SeasonRace games={games} loading={!loaded} />
      </motion.div>

      {/* 3. Headline metric cards + superlatives carousel. */}
      <HeadlineStats
        games={games}
        loaded={loaded}
        playersLoaded={playersLoaded}
        totalPlayerCount={totalPlayerCount}
        variants={sectionVariants}
      />
      <div className="relative shrink-0">
        <SuperlativesMarquee metrics={metrics} loaded={loaded} avatarMap={avatarMap} />
      </div>

      {/* 4. Lifetime profit chart + recent sessions. The recent panel
          surfaces from `lg`; stacks below the chart on mobile. */}
      <div className="md:flex-1 md:min-h-0 px-4 md:px-6 xl:px-12 pb-4 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(320px,28rem)] gap-3">
        <LifetimeProfitPanel players={chartData} loaded={loaded} variants={sectionVariants} />
        <RecentSessionsPanel
          games={games}
          loaded={loaded}
          avatarsLoading={avatarsLoading}
          avatarMap={avatarMap}
          variants={sectionVariants}
        />
      </div>
    </motion.div>
  );
}
