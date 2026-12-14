"use client";

// Auto-surfacing banner that links to the quarterly "Season Wrap" (backlog
// F10) — same component family as YearlyRecapBanner.tsx, just scoped to a
// quarter instead of a year, and dismissible once opened instead of showing
// on a fixed calendar window.
//
// Shows the most recently finished quarter (see
// src/lib/quarterly-wrap.ts's mostRecentFinishedQuarter) as long as it's
// within WRAP_BANNER_WINDOW_DAYS of ending and hasn't been opened yet
// (localStorage, see src/lib/wrap-opened.ts — the wrap page itself marks it
// opened on render). Self-suppresses with no DB read: everything here is
// derived from the same effective games list every other Home card uses.

import Link from "next/link";
import { useMemo } from "react";
import { Trophy, ArrowRight } from "lucide-react";
import { useIsMounted } from "@/lib/use-hydration";
import { historicalGames, type HistoricalGame } from "@/lib/historical-games";
import { mostRecentFinishedQuarter } from "@/lib/quarterly-wrap";
import { isWrapOpened } from "@/lib/wrap-opened";

export default function QuarterWrapBanner({ games = historicalGames }: { games?: HistoricalGame[] }) {
  const season = useMemo(() => mostRecentFinishedQuarter(games, new Date()), [games]);

  // localStorage only exists client-side: treat it as "not opened" for the
  // server render and the first (hydrating) client render (both match, no
  // mismatch), then read the real flag from the next render on.
  const mounted = useIsMounted();
  const opened = mounted && season ? isWrapOpened(season.id) : false;

  if (!season || opened) return null;

  return (
    <Link
      href={`/recap/${season.year}/q${season.quarter}#awards`}
      className="block rounded-2xl border border-yellow-400/30 bg-gradient-to-br from-yellow-400/10 via-orange-400/5 to-cyan-400/5 hover:border-yellow-400/60 backdrop-blur-xl p-4 mb-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-yellow-400/15 border border-yellow-400/40 shrink-0">
            <Trophy size={18} className="text-yellow-400" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-black tracking-widest uppercase text-yellow-400/90">
              Season Wrap
            </p>
            <p className="text-base md:text-lg font-black truncate">
              {season.label} in Poker
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest uppercase text-yellow-400 shrink-0">
          Open
          <ArrowRight size={12} />
        </span>
      </div>
    </Link>
  );
}
