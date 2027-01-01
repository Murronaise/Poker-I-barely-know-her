"use client";

// Auto-surfacing banner that links to the quarterly "Season wrap" (backlog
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

import Row from "@/components/vault/Row";
import { useMemo } from "react";
import { useIsMounted } from "@/lib/use-hydration";
import type { HistoricalGame } from "@/lib/historical-games";
import { mostRecentFinishedQuarter } from "@/lib/quarterly-wrap";
import { hideIfWrapOpened, isWrapOpened } from "@/lib/wrap-opened";
import InlineScript from "@/components/InlineScript";

export default function QuarterWrapBanner({ games, now }: { games: HistoricalGame[]; now: Date }) {
  const season = useMemo(() => mostRecentFinishedQuarter(games, now), [games, now]);

  // localStorage only exists client-side: treat it as "not opened" for the
  // server render and the first (hydrating) client render (both match, no
  // mismatch), then read the real flag from the next render on.
  const mounted = useIsMounted();
  const opened = mounted && season ? isWrapOpened(season.id) : false;

  if (!season || opened) return null;

  return (
    <>
      <Row id="wrap-banner" suppressHydrationWarning icon="trophy" title={`${season.label} in Poker`} detail="The season wrap, with its awards" end="Open" href={`/recap/${season.year}/q${season.quarter}#awards`} />
      {/* Opened on this phone: gone before the page is drawn, not a moment after. */}
      <InlineScript code={hideIfWrapOpened(season.id, "wrap-banner")} />
    </>
  );
}
