"use client";

import { useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import type { Variants } from "framer-motion";
import { Activity, Coins, Users, TrendingUp, ChevronRight } from "lucide-react";
import type { HistoricalGame } from "@/lib/historical-games";
import { Skeleton } from "@/components/Skeleton";
import { formatCurrency } from "@/lib/format";

type Props = {
  games: HistoricalGame[];
  loaded: boolean;
  totalPlayerCount: number;
  variants: Variants;
};

export default function HeadlineStats({ games, loaded, totalPlayerCount, variants }: Props) {
  const totalVolume = useMemo(() => games.reduce((sum, g) => sum + g.totalPot, 0), [games]);
  const biggestGame = useMemo(() => {
    if (games.length === 0) return null;
    return games.reduce(
      (best, g) => (g.totalPot > (best?.totalPot ?? 0) ? g : best),
      games[0],
    );
  }, [games]);

  const headlineStats = useMemo(() => {
    const biggest = biggestGame;
    return [
      {
        label: "Sessions",
        value: String(games.length),
        icon: Activity,
        color: "text-[#39FF14]",
        href: "/games",
        ariaLabel: `${games.length} sessions tracked. Open games list.`,
      },
      {
        label: "Total Volume",
        // Narrow cards (phones and the 4-up row below lg) show this instead
        // so the label never ellipsizes ("TOTAL VO…").
        shortLabel: "Volume",
        value: formatCurrency(totalVolume),
        icon: Coins,
        color: "text-cyan-400",
        href: "/stats",
        ariaLabel: `Total volume ${formatCurrency(totalVolume)}. Open volume breakdown.`,
      },
      {
        label: "Players",
        value: String(totalPlayerCount),
        icon: Users,
        color: "text-yellow-400",
        href: "/players",
        ariaLabel: `${totalPlayerCount} players. Open roster.`,
      },
      {
        label: "Biggest Pot",
        value: biggest ? formatCurrency(biggest.totalPot) : "£0.00",
        icon: TrendingUp,
        color: "text-[#39FF14]",
        href: biggest ? `/games/history/${biggest.id}` : "/games",
        ariaLabel: biggest
          ? `Biggest pot ${formatCurrency(biggest.totalPot)} on ${biggest.date}. Open that session.`
          : "No sessions",
      },
    ];
  }, [games, totalVolume, totalPlayerCount, biggestGame]);

  return (
      <motion.div variants={variants} className="px-4 md:px-6 xl:px-12 shrink-0">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
          {headlineStats.map((s, i) => {
            // The Players card is the only headline whose source of truth
            // includes client-side data (registered + local extras). Swap in
            // the live total so the tile matches the /players roster.
            const isPlayersCard = s.label === "Players";
            const displayValue = isPlayersCard ? String(totalPlayerCount) : s.value;
            const displayAriaLabel = isPlayersCard
              ? `${totalPlayerCount} players. Open roster.`
              : s.ariaLabel;
            return (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={{ scale: 1.02, y: -2 }}
              transition={{ delay: 0.08 + i * 0.06, duration: 0.4, ease: "easeOut" }}
            >
              <Link
                href={s.href}
                aria-label={displayAriaLabel}
                className="h-full bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-2.5 sm:p-3 flex items-center gap-2 sm:gap-3 hover:border-[#39FF14]/40 hover:bg-white/10 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 group"
              >
                <div className="p-1.5 sm:p-2 rounded-lg bg-black/30 border border-white/5 shrink-0">
                  <s.icon className={`${s.color} w-3.5 h-3.5 sm:w-4 sm:h-4`} size={16} aria-hidden="true" />
                </div>
                {/* Sized so label + value fit without an ellipsis at 320px+:
                    tighter padding/icon on phones, the chevron only where
                    there's room (2-up from sm, 4-up from lg), and the short
                    label on narrow cards. `truncate` stays only as a last-
                    resort guard so all four cards keep one line / one height. */}
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] sm:text-xs font-bold tracking-wider lg:tracking-widest uppercase text-white/40 truncate">
                    {s.shortLabel ? (
                      <>
                        <span className="lg:hidden">{s.shortLabel}</span>
                        <span className="hidden lg:inline">{s.label}</span>
                      </>
                    ) : (
                      s.label
                    )}
                  </p>
                  {loaded ? (
                    <p className="text-base sm:text-lg lg:text-xl font-black text-white tabular-nums truncate animate-count-pop">
                      {displayValue}
                    </p>
                  ) : (
                    <Skeleton className="mt-1 h-6 w-16" />
                  )}
                </div>
                <ChevronRight
                  size={14}
                  aria-hidden="true"
                  className="hidden sm:block md:hidden lg:block text-white/20 group-hover:text-[#39FF14] transition-colors shrink-0"
                />
              </Link>
            </motion.div>
            );
          })}
        </div>
      </motion.div>
  );
}
