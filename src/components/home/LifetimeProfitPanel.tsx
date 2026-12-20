"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/Skeleton";
import LifetimeProfitChart from "@/components/LazyLifetimeProfitChart";
import { CONSOLE_PANEL, ConsoleRail, ConsoleTag } from "./console-kit";

type Props = {
  players: { name: string; profit: number; magnitude: number }[];
  loaded: boolean;
  /** Delay for the CSS entrance (`rise-in`), in ms. */
  riseDelayMs?: number;
};

export default function LifetimeProfitPanel({ players, loaded, riseDelayMs = 0 }: Props) {
  return (
        <div
          style={{ "--rise-delay": `${riseDelayMs}ms` } as CSSProperties}
          className={`rise-in ${CONSOLE_PANEL} bg-white/5 border-white/10 pl-4 pr-3 py-3 md:p-5 md:pl-6 flex flex-col min-h-[320px] md:min-h-0`}
        >
          <ConsoleRail tone="green" />
          <div className="flex items-end justify-between mb-3 gap-3 shrink-0">
            <div className="min-w-0">
              <ConsoleTag tone="green">P/L</ConsoleTag>
              <h2 className="mt-1.5 text-base md:text-lg font-black tracking-widest uppercase">
                Lifetime Profit
              </h2>
              <div className="text-sm text-white/40 mt-1 flex items-center gap-1">
                <span>All sessions ·</span>
                {loaded ? (
                  <span>{players.length} players</span>
                ) : (
                  <>
                    <Skeleton className="inline-block h-3.5 w-14 rounded-md" />
                    <span>players</span>
                  </>
                )}
              </div>
            </div>
            <Link
              href="/leaderboards"
              className="inline-flex shrink-0 items-center gap-1 min-h-11 font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-white/50 hover:text-[#39FF14] transition-colors"
            >
              <span className="hidden sm:inline">Full&nbsp;</span>Leaderboard
              <ChevronRight size={12} />
            </Link>
          </div>
          {/* The chart sizes itself to the panel: on narrow screens it
              rotates player names and slims the y-axis so every player fits
              without sideways scrolling (it only falls back to a scroller,
              with its own swipe hint, for a very large roster). */}
          <div className="relative flex-1 min-h-0">
            <div className="h-full w-full">
              {loaded ? (
                <LifetimeProfitChart players={players} />
              ) : (
                <Skeleton className="w-full h-full min-h-[240px] rounded-xl" />
              )}
            </div>
          </div>
        </div>
  );
}
