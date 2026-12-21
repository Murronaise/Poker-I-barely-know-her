"use client";

// Auto-surfacing banner that links to the yearly recap story when there's
// data worth recapping. We show it any time the previous calendar year has
// historical sessions (so end-of-year revisits feel natural) and during
// December for the current year (so it's hot off the press as you play
// the last sessions of the year).
//
// Self-suppresses when there's nothing to recap to avoid a dead link.

import Link from "next/link";
import { useMemo } from "react";
import { Trophy, Play } from "lucide-react";
import { historicalGames, type HistoricalGame } from "@/lib/historical-games";

export default function YearlyRecapBanner({ games = historicalGames }: { games?: HistoricalGame[] }) {
  const target = useMemo<{ year: number; subtitle: string } | null>(() => {
    const now = new Date();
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
      return { year: thisYear, subtitle: "Awards Night" };
    }
    if (has(lastYear)) {
      return { year: lastYear, subtitle: "Year in review" };
    }
    return null;
  }, [games]);

  if (!target) return null;

  return (
    <Link
      href={`/recap/${target.year}/story`}
      className="flex items-center gap-2.5 rounded-xl border border-yellow-400/30 bg-gradient-to-br from-yellow-400/10 via-orange-400/5 to-cyan-400/5 hover:border-yellow-400/60 backdrop-blur-xl px-3.5 py-2.5 mb-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400/60"
    >
      <Trophy size={15} className="text-yellow-400 shrink-0" aria-hidden="true" />
      <span className="flex-1 min-w-0 text-sm font-bold truncate">
        <span className="text-yellow-400/90">{target.subtitle}</span>
        <span className="text-white/50"> · </span>
        {target.year} in Poker
      </span>
      <span className="inline-flex items-center gap-1 text-[11px] font-black tracking-widest uppercase text-yellow-400 shrink-0">
        Play
        <Play size={11} fill="currentColor" aria-hidden="true" />
      </span>
    </Link>
  );
}
