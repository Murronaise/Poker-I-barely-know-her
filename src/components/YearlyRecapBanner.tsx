"use client";

// Auto-surfacing banner that links to the yearly recap story when there's
// data worth recapping. We show it any time the previous calendar year has
// historical sessions (so end-of-year revisits feel natural) and during
// December for the current year (so it's hot off the press as you play
// the last sessions of the year).
//
// `now` comes from Home: its page can be a saved copy from before midnight.
// Self-suppresses when there's nothing to recap to avoid a dead link.

import Row from "@/components/vault/Row";
import { useMemo } from "react";
import type { HistoricalGame } from "@/lib/historical-games";

export default function YearlyRecapBanner({ games, now }: { games: HistoricalGame[]; now: Date }) {
  const target = useMemo<{ year: number; subtitle: string } | null>(() => {
    const thisYear = now.getFullYear();
    const lastYear = thisYear - 1;

    const has = (year: number) =>
      games.some((g) => {
        const d = new Date(g.date);
        return Number.isFinite(d.getTime()) && d.getFullYear() === year;
      });

    // December of the current year — surface this year's recap so the dec
    // sessions appear right next to it. Otherwise show last year's recap
    // for January-November.
    if (now.getMonth() === 11 && has(thisYear)) {
      return { year: thisYear, subtitle: "Awards night" };
    }
    if (has(lastYear)) {
      return { year: lastYear, subtitle: "Your year in review" };
    }
    return null;
  }, [games, now]);

  if (!target) return null;

  return <Row icon="gift" title={`Your ${target.year} is ready`} detail={`${target.subtitle}, about a minute`} end="Play" href={`/recap/${target.year}/story`} />;
}
