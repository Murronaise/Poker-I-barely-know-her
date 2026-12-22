"use client";

// "Form" card on the Me tab. The next-game card is <NextGameVoteCard> and the
// money card is <AccountBalance>, both rendered by the page alongside this.

import { useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ChevronRight, Activity } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { isWin, isLoss } from "@/lib/win-rule";
import { type HistoricalGame } from "@/lib/historical-games";
import Sparkline from "@/components/Sparkline";
import { Skeleton } from "@/components/Skeleton";

const CARD = "bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-5 md:p-6";

export function FormCard({
  games,
  gamesLoaded,
  keys,
}: {
  games: HistoricalGame[];
  gamesLoaded: boolean;
  /** Lower-cased roster names (player name + aliases); null while loading. */
  keys: string[] | null;
}) {

  // Newest first (games arrive most-recent-first).
  const sessions = useMemo(() => {
    if (!keys) return [];
    const out: { id: string; date: string; net: number }[] = [];
    for (const g of games) {
      const p = g.players.find((pl) => keys.includes(pl.name.toLowerCase()));
      if (p) out.push({ id: g.id, date: g.date, net: p.cashOut - p.buyIn });
    }
    return out;
  }, [games, keys]);

  const loading = !gamesLoaded || keys === null;
  const last = sessions[0];
  const recent = sessions.slice(0, 5);
  const chrono = [...recent].reverse();
  const cumulative = chrono.reduce<number[]>((acc, s) => {
    acc.push((acc.length ? acc[acc.length - 1] : 0) + s.net);
    return acc;
  }, []);
  const recentTotal = recent.reduce((n, s) => n + s.net, 0);

  return (
    <section aria-labelledby="form-heading" className={CARD}>
      <div className="flex items-center gap-2 mb-1">
        <Activity size={18} className="text-cyan-400" aria-hidden="true" />
        <h2 id="form-heading" className="text-lg font-black uppercase">Form</h2>
      </div>

      {loading ? (
        <div className="mt-3 space-y-3" aria-busy="true">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-8" />
        </div>
      ) : !last ? (
        <p className="text-sm text-white/60 mt-2">No sessions yet.</p>
      ) : (
        <>
          <Link
            href={`/games/history/${encodeURIComponent(last.id)}`}
            className="group mt-2 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-black tracking-widest uppercase text-white/55">Last result</p>
              <p className={`text-2xl md:text-3xl font-black tabular-nums ${last.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
                {formatMoney(last.net, { signed: true })}
              </p>
              <p className="text-xs text-white/55 truncate group-hover:text-[#39FF14] transition-colors">{last.date}</p>
            </div>
            <ChevronRight size={18} className="text-white/50 group-hover:text-[#39FF14] transition-colors shrink-0" aria-hidden="true" />
          </Link>

          <div className="mt-4 pt-4 border-t border-white/5 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-black tracking-widest uppercase text-white/55 mb-1.5">
                Last {recent.length} session{recent.length === 1 ? "" : "s"}
              </p>
              <div className="flex items-center gap-1.5">
                {chrono.map((s, i) => (
                  <motion.span
                    key={s.id}
                    initial={{ opacity: 0, scale: 0.6 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.06 }}
                    title={`${s.date}: ${formatMoney(s.net, { signed: true })}`}
                    className={`w-6 h-6 rounded-md text-xs font-black flex items-center justify-center border ${
                      isWin(s.net)
                        ? "bg-[#39FF14]/15 border-[#39FF14]/40 text-[#39FF14]"
                        : isLoss(s.net)
                          ? "bg-red-500/15 border-red-500/40 text-red-400"
                          : "bg-white/10 border-white/20 text-white/60"
                    }`}
                  >
                    {isWin(s.net) ? "W" : isLoss(s.net) ? "L" : "–"}
                  </motion.span>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              {cumulative.length >= 2 && (
                <Sparkline data={cumulative} positive={recentTotal >= 0} width={84} height={26} />
              )}
              <span className={`text-xs font-black tabular-nums ${recentTotal >= 0 ? "text-[#39FF14]" : "text-red-400"}`}>
                {formatMoney(recentTotal, { signed: true })}
              </span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
