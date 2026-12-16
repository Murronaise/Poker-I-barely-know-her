"use client";

import { useMemo } from "react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Calendar, Crown, ChevronRight, History } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatMoney } from "@/lib/money";
import { rankTable } from "@/lib/guests";

type Props = {
  games: HistoricalGame[];
  loaded: boolean;
  avatarsLoading: boolean;
  avatarMap: Record<string, string>;
  /** Delay for the CSS entrance (`rise-in`), in ms. */
  riseDelayMs?: number;
};

export default function RecentSessionsPanel({ games, loaded, avatarsLoading, avatarMap, riseDelayMs = 0 }: Props) {
  const recentSessions = useMemo(() => {
    return games.slice(0, 4).map((g) => {
      const ranked = rankTable(g);
      const winner = ranked[0];
      return {
        id: g.id,
        date: g.date,
        duration: g.duration,
        blinds: g.blinds,
        pot: g.totalPot,
        playerCount: ranked.length,
        winner: winner ? { name: winner.name, net: winner.net, cashOut: winner.cashOut, buyIn: winner.buyIn } : null,
      };
    });
  }, [games]);

  return (
        <aside
          style={{ "--rise-delay": `${riseDelayMs}ms` } as CSSProperties}
          aria-label="Recent sessions"
          className="rise-in flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 min-h-0 max-h-[420px] max-md:max-h-none lg:max-h-none"
        >
          <div className="flex items-center justify-between mb-3 shrink-0">
            <div className="flex items-center gap-3">
              <History className="text-[#39FF14]" size={18} />
              <h2 className="text-base md:text-lg font-black tracking-widest uppercase">
                Recent
              </h2>
            </div>
            <Link
              href="/games"
              className="inline-flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50 hover:text-[#39FF14] transition-colors"
            >
              View All
              <ChevronRight size={12} />
            </Link>
          </div>

          <div
            className="flex-1 min-h-0 overflow-auto flex flex-col gap-2"
            aria-busy={avatarsLoading || !loaded}
          >
            {!loaded
              ? [0, 1, 2, 3].map((i) => (
                  <Skeleton
                    key={`recent-skeleton-${i}`}
                    className={`h-[124px] rounded-xl ${i === 3 ? "max-md:hidden" : ""}`}
                  />
                ))
              : recentSessions.map((s, i) => {
              if (!s.winner) return null;
              const positive = s.winner.net >= 0;
              return (
                <Link
                  key={s.id}
                  href={`/games/history/${s.id}`}
                  // Phones show three whole games; the panel grows to fit
                  // them rather than scrolling inside the page.
                  className={`block bg-black/20 border border-white/5 hover:bg-white/[0.05] hover:border-[#39FF14]/30 rounded-xl p-3 transition-all group ${
                    i === 3 ? "max-md:hidden" : ""
                  }`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-white/80">
                      <Calendar size={11} className="text-[#39FF14]/60" />
                      {s.date}
                    </div>
                    <span className="text-xs font-mono text-white/50">{s.duration}</span>
                  </div>

                  <div className="flex items-center gap-2.5 mb-2.5">
                    <div className="relative shrink-0">
                      <PlayerAvatar
                        name={s.winner.name}
                        avatarUrl={avatarMap[s.winner.name]}
                        size={40}
                        className="rounded-full border-2 border-yellow-400/40"
                      />
                      <Crown
                        size={12}
                        className="absolute -top-1 -right-1 text-yellow-400 drop-shadow-[0_0_4px_rgba(250,204,21,0.6)]"
                      />
                    </div>
                    {/* Headline number is the winner's final stack (£81.50)
                        not the net (£56.50) — readers expected to see what
                        they walked away with. The smaller line keeps the net
                        visible because that's still the meaningful tracking
                        figure (cash-out − buy-in). */}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate">{s.winner.name}</p>
                      <p className="text-base font-black tabular-nums text-white">
                        {formatMoney(s.winner.cashOut)}
                      </p>
                      <p
                        className={`text-xs font-bold tabular-nums ${
                          positive ? "text-[#39FF14]" : "text-red-400"
                        }`}
                      >
                        {formatMoney(s.winner.net, { signed: true })} profit
                      </p>
                    </div>
                    <ChevronRight
                      size={14}
                      className="text-white/20 group-hover:text-[#39FF14] transition-colors shrink-0"
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-white/40">
                    <span className="font-mono">{s.blinds}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-cyan-400 font-bold">{formatMoney(s.pot)}</span>
                      <span className="text-white/30">·</span>
                      <span>{s.playerCount}p</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </aside>
  );
}
