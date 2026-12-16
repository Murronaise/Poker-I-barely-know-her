"use client";

import { useMemo, type CSSProperties } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Activity, Coins, Users, TrendingUp, ChevronRight } from "lucide-react";
import type { HistoricalGame } from "@/lib/historical-games";
import { Skeleton } from "@/components/Skeleton";
import CountUpNumber from "@/components/CountUpNumber";
import { formatCurrency } from "@/lib/format";

type Props = {
  games: HistoricalGame[];
  /** Games have been fetched (sessions, volume, biggest pot are real). */
  loaded: boolean;
  /** The Players count has been resolved (seed roster + registered extras). */
  playersLoaded: boolean;
  totalPlayerCount: number;
  /** Delay for the CSS entrance (`rise-in`), in ms. */
  riseDelayMs?: number;
};

export default function HeadlineStats({ games, loaded, playersLoaded, totalPlayerCount, riseDelayMs = 0 }: Props) {
  const totalVolume = useMemo(() => games.reduce((sum, g) => sum + g.totalPot, 0), [games]);
  const biggestGame = useMemo(() => {
    if (games.length === 0) return null;
    return games.reduce(
      (best, g) => (g.totalPot > (best?.totalPot ?? 0) ? g : best),
      games[0],
    );
  }, [games]);

  // Each tile has its own `ready` flag. Until it is true the tile shows a
  // skeleton and a "loading" aria-label, so no 0 / £0.00 / "No sessions"
  // is ever rendered or announced for data that simply hasn't arrived yet.
  // A zero only appears once the data has loaded and is genuinely empty.
  const headlineStats = useMemo(() => {
    const biggest = biggestGame;
    return [
      {
        label: "Sessions",
        ready: loaded,
        value: String(games.length),
        icon: Activity,
        // Matches the Calendar / Season Race cards: a subtle coloured border
        // and glow, tied to the icon colour.
        tint: "border-[#39FF14]/30 bg-gradient-to-br from-[#39FF14]/10 to-transparent hover:border-[#39FF14]/60 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]",
        color: "text-[#39FF14]",
        href: "/games",
        ariaLabel: loaded
          ? `${games.length} sessions tracked. Open games list.`
          : "Sessions loading. Open games list.",
      },
      {
        label: "Total Pot",
        // Narrow cards (phones and the 4-up row below lg) show this instead
        // so the label never ellipsizes.
        shortLabel: "Pot",
        ready: loaded,
        value: formatCurrency(totalVolume),
        icon: Coins,
        tint: "border-[#39FF14]/30 bg-gradient-to-br from-[#39FF14]/10 to-transparent hover:border-[#39FF14]/60 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]",
        color: "text-[#39FF14]",
        href: "/stats",
        ariaLabel: loaded
          ? `Total pot ${formatCurrency(totalVolume)}. Open the breakdown.`
          : "Total pot loading. Open the breakdown.",
      },
      {
        label: "Players",
        ready: playersLoaded,
        value: String(totalPlayerCount),
        icon: Users,
        tint: "border-[#39FF14]/30 bg-gradient-to-br from-[#39FF14]/10 to-transparent hover:border-[#39FF14]/60 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]",
        color: "text-[#39FF14]",
        href: "/players",
        ariaLabel: playersLoaded
          ? `${totalPlayerCount} players. Open roster.`
          : "Players loading. Open roster.",
      },
      {
        label: "Biggest Pot",
        ready: loaded,
        value: biggest ? formatCurrency(biggest.totalPot) : "£0.00",
        icon: TrendingUp,
        tint: "border-[#39FF14]/30 bg-gradient-to-br from-[#39FF14]/10 to-transparent hover:border-[#39FF14]/60 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]",
        color: "text-[#39FF14]",
        href: biggest ? `/games/history/${biggest.id}` : "/games",
        ariaLabel: !loaded
          ? "Biggest pot loading. Open games list."
          : biggest
            ? `Biggest pot ${formatCurrency(biggest.totalPot)} on ${biggest.date}. Open that session.`
            : "No sessions",
      },
    ];
  }, [games, loaded, playersLoaded, totalVolume, totalPlayerCount, biggestGame]);

  return (
      <div className="px-4 md:px-6 xl:px-12 shrink-0">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3">
          {headlineStats.map((s, i) => (
            // Entrance is CSS (`rise-in`, on this wrapper) so it plays before
            // the JS loads; Framer only handles the hover lift inside it (a
            // CSS animation's end state would override Framer's transform if
            // both sat on one element).
            <div
              key={s.label}
              className="rise-in"
              style={{ "--rise-delay": `${riseDelayMs + 80 + i * 60}ms` } as CSSProperties}
            >
            <motion.div
              className="h-full"
              whileHover={{ scale: 1.02, y: -2 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
            >
              <Link
                href={s.href}
                aria-label={s.ariaLabel}
                className={`h-full bg-white/5 backdrop-blur-xl border rounded-2xl p-2.5 sm:p-3 flex items-center gap-2 sm:gap-3 ${s.tint} hover:bg-white/10 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 group`}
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
                  <p className="text-xs font-bold tracking-wider lg:tracking-widest uppercase text-white/40 truncate">
                    {s.shortLabel ? (
                      <>
                        <span className="lg:hidden">{s.shortLabel}</span>
                        <span className="hidden lg:inline">{s.label}</span>
                      </>
                    ) : (
                      s.label
                    )}
                  </p>
                  {s.ready ? (
                    <p className="text-base sm:text-lg lg:text-xl font-black text-white tabular-nums truncate animate-count-pop">
                      <CountUpNumber text={s.value} />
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
            </div>
          ))}
        </div>
      </div>
  );
}
