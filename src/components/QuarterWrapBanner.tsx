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
import { hideIfWrapOpened, isWrapOpened } from "@/lib/wrap-opened";
import InlineScript from "@/components/InlineScript";

export default function QuarterWrapBanner({ games = historicalGames, now }: { games?: HistoricalGame[]; now: Date }) {
  const season = useMemo(() => mostRecentFinishedQuarter(games, now), [games, now]);

  // localStorage only exists client-side: treat it as "not opened" for the
  // server render and the first (hydrating) client render (both match, no
  // mismatch), then read the real flag from the next render on.
  const mounted = useIsMounted();
  const opened = mounted && season ? isWrapOpened(season.id) : false;

  if (!season || opened) return null;

  return (
    <>
      <Link
        id="wrap-banner"
        suppressHydrationWarning
        href={`/recap/${season.year}/q${season.quarter}#awards`}
        className="flex items-center gap-2.5 rounded-xl border border-yellow-400/30 bg-gradient-to-br from-yellow-400/10 via-orange-400/5 to-cyan-400/5 hover:border-yellow-400/60 backdrop-blur-xl px-3.5 py-2.5 mb-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
      >
        <Trophy size={15} className="text-yellow-400 shrink-0" aria-hidden="true" />
        <span className="flex-1 min-w-0 text-sm font-bold truncate">
          <span className="text-yellow-400/90">Season Wrap</span>
          <span className="text-white/50"> · </span>
          {season.label} in Poker
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-black tracking-wider uppercase text-yellow-400 shrink-0">
          Open
          <ArrowRight size={11} />
        </span>
      </Link>
      {/* Opened on this phone: gone before the page is drawn, not a moment after. */}
      <InlineScript code={hideIfWrapOpened(season.id, "wrap-banner")} />
    </>
  );
}
