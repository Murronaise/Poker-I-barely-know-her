"use client";

// "Form" on the Me tab. The next-game card is <NextGameVoteCard> and the
// money card is <AccountBalance>, both rendered by the page alongside this.

import { useMemo } from "react";
import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import { formatMoney } from "@/lib/money";
import { isWin, isLoss } from "@/lib/win-rule";
import { type HistoricalGame } from "@/lib/historical-games";
import { ROW, RowWords } from "@/components/vault/Row";
import Sparkline from "@/components/Sparkline";
import { Skeleton } from "@/components/Skeleton";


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
    <section aria-labelledby="form-heading">
      <h2 id="form-heading" className="text-[19px] font-bold leading-tight">Form</h2>

      {loading ? (
        <div className="mt-3 space-y-3" aria-busy="true">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-8" />
        </div>
      ) : !last ? (
        <p className="mt-2 text-[15px] text-[#C9C4B8]">No nights yet.</p>
      ) : (
        <>
          <Link href={`/games/history/${encodeURIComponent(last.id)}`} className={`${ROW} mt-1`}>
            <RowWords title="Last result" detail={last.date} />
            <span className={`shrink-0 text-[22px] font-bold ${last.net >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{formatMoney(last.net, { signed: true })}</span>
            <ChevronRight size={17} className="shrink-0 text-white/60" aria-hidden="true" />
          </Link>
          <div className="flex min-h-[78px] items-center justify-between gap-3 pt-2">
            <div>
              <p className="mb-1.5 text-[15px] font-medium text-[#C9C4B8]">Last {recent.length} night{recent.length === 1 ? "" : "s"}</p>
              <div className="flex items-center gap-1.5">
                {chrono.map((s) => (
                  <span
                    key={s.id}
                    title={`${s.date}: ${formatMoney(s.net, { signed: true })}`}
                    className={`grid size-7 place-items-center rounded-full text-[14px] font-bold shadow-[inset_0_0_0_1.5px_currentColor] ${isWin(s.net) ? "text-[#7DFF62]" : isLoss(s.net) ? "text-[#FF6F61]" : "text-[#C9C4B8]"}`}
                  >
                    {isWin(s.net) ? "W" : isLoss(s.net) ? "L" : "–"}
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              {cumulative.length >= 2 && <Sparkline data={cumulative} positive={recentTotal >= 0} width={84} height={26} />}
              <span className={`text-[17px] font-bold ${recentTotal >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{formatMoney(recentTotal, { signed: true })}</span>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
