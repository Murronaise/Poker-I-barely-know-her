"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/Skeleton";
import LifetimeProfitChart from "@/components/LazyLifetimeProfitChart";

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
          className="rise-in bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-3 md:p-5 flex flex-col min-h-[320px] md:min-h-0"
        >
          <div className="flex items-end justify-between mb-3 gap-3 shrink-0">
            <div>
              <h2 className="text-base md:text-lg font-black tracking-widest uppercase">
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
              className="inline-flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50 hover:text-[#39FF14] transition-colors"
            >
              Full Leaderboard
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
