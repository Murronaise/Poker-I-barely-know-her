"use client";

// The final standings table on the results screen.
//
// AN2: the first time a game's results appear, the rows are revealed like a
// drumroll: last place lands first, climbing to the top, then a held breath
// and the biggest winner drops in with a gold glow and a burst of chips and
// confetti. Every row sits in its final place from the start, so nothing
// jumps about. Tapping the table skips to the end. With `revealing` off this
// is just the plain table.

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Crown } from "lucide-react";
import AchievementBurst from "@/components/AchievementBurst";
import { formatMoney } from "@/lib/money";
import { DRUMROLL_S, revealSchedule } from "@/lib/standings-reveal";
import type { PlayerState } from "./types";
import { GuestBadge } from "./PlayerRosterRows";

export type RankedPlayer = PlayerState & { net: number };

// Phones get two columns (name and result, with buy-in and cash-out underneath
// the name) so nobody has to scroll sideways to see how they did.
const COLUMNS = "grid grid-cols-[1fr_auto] sm:grid-cols-4 gap-4 px-5";
const ROW = `${COLUMNS} py-3 items-center hover:bg-white/5 transition-colors`;

function RowCells({
  player: p,
  first,
  revealAt,
  winner,
}: {
  player: RankedPlayer;
  first: boolean;
  /** Set while the reveal is running: when this row lands, in seconds. */
  revealAt?: number;
  winner?: boolean;
}) {
  // Crown is always in the DOM so the column width doesn't jump when the
  // leader changes between players.
  const crown = (
    <Crown size={14} className={`shrink-0 ${first ? "text-yellow-400" : "invisible"}`} />
  );
  const money = formatMoney(p.net, { signed: true });
  return (
    <>
      <div className="min-w-0">
        <div className="font-bold flex items-center gap-2">
          {winner && revealAt !== undefined ? (
            <motion.span
              className="flex shrink-0"
              initial={{ scale: 0, rotate: -60, y: -14 }}
              animate={{ scale: 1, rotate: 0, y: 0 }}
              transition={{ delay: revealAt + 0.15, type: "spring", stiffness: 380, damping: 12 }}
            >
              {crown}
            </motion.span>
          ) : (
            crown
          )}
          <span>{p.name}</span>
          {p.guest && <GuestBadge />}
        </div>
        <div className="sm:hidden pl-[22px] text-xs text-white/45">
          {formatMoney(p.buyIn)} in · {formatMoney(p.cashOut || 0)} out
        </div>
      </div>
      <div className="hidden sm:block text-right text-white/70 text-base">{formatMoney(p.buyIn)}</div>
      <div className="hidden sm:block text-right text-white/70 text-base">
        {formatMoney(p.cashOut || 0)}
      </div>
      <div
        className={`text-right font-black text-xl whitespace-nowrap ${p.net >= 0 ? "text-[#39FF14]" : "text-red-400"}`}
      >
        {winner && revealAt !== undefined ? (
          <motion.span
            className="inline-block origin-right"
            initial={{ scale: 0.5 }}
            animate={{ scale: [0.5, 1.4, 1], textShadow: "0 0 14px rgba(57,255,20,0)" }}
            transition={{ delay: revealAt, duration: 0.6, ease: "easeOut" }}
            style={{ textShadow: "0 0 14px rgba(57,255,20,0.9)" }}
          >
            {money}
          </motion.span>
        ) : (
          money
        )}
      </div>
    </>
  );
}

/** A row that hasn't landed yet: a faint face-down bar holding its place. */
function HiddenRow({ revealAt, drumroll }: { revealAt: number; drumroll: boolean }) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center gap-3 px-5"
      initial={{ opacity: 1 }}
      animate={{ opacity: 0 }}
      transition={{ delay: revealAt, duration: 0.15 }}
    >
      {drumroll ? (
        // The held breath: the top slot heats up and rattles.
        <motion.div
          className="h-8 flex-1 flex items-center px-4 rounded-lg border border-yellow-400/40 bg-yellow-400/10 text-xs font-black tracking-[0.3em] uppercase text-yellow-400"
          initial={{ opacity: 0.25, boxShadow: "inset 0 0 0px rgba(250,204,21,0)" }}
          animate={{
            opacity: 1,
            boxShadow: "inset 0 0 22px rgba(250,204,21,0.55)",
            x: [0, -2, 2, -3, 3, -4, 4, -4, 4, 0],
          }}
          transition={{ delay: revealAt - DRUMROLL_S, duration: DRUMROLL_S, ease: "easeIn" }}
        >
          Drumroll…
        </motion.div>
      ) : (
        <div className="h-2.5 flex-1 rounded-full bg-white/[0.06]" />
      )}
    </motion.div>
  );
}

export default function StandingsTable({
  ranked,
  revealing,
  onRevealDone,
}: {
  /** Biggest winner first. */
  ranked: RankedPlayer[];
  revealing: boolean;
  onRevealDone: () => void;
}) {
  const { delays, winners, winnerAt, totalS } = revealSchedule(ranked.map((p) => p.net));
  const topRowRef = useRef<HTMLDivElement>(null);
  // Where on screen the winner's burst comes from; null = no burst.
  const [burstTop, setBurstTop] = useState<number | null>(null);
  const doneRef = useRef(onRevealDone);
  useEffect(() => {
    doneRef.current = onRevealDone;
  });

  useEffect(() => {
    if (!revealing) return;
    const burst =
      winnerAt === null
        ? undefined
        : setTimeout(() => {
            const r = topRowRef.current?.getBoundingClientRect();
            setBurstTop(r ? r.top + r.height / 2 : window.innerHeight * 0.45);
          }, winnerAt * 1000);
    const done = setTimeout(() => doneRef.current(), totalS * 1000);
    return () => {
      clearTimeout(burst);
      clearTimeout(done);
    };
  }, [revealing, winnerAt, totalS]);

  return (
    <>
      {burstTop !== null && (
        <AchievementBurst originTop={burstTop} amount={0.6} onDone={() => setBurstTop(null)} />
      )}
      <div
        className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl"
        onClick={revealing ? onRevealDone : undefined}
        data-revealing={revealing || undefined}
      >
        <div className="overflow-x-auto">
          <div className="sm:min-w-[560px]">
            <div className={`${COLUMNS} py-3 border-b border-white/10 bg-black/40 text-sm font-bold text-white/40 uppercase tracking-wider`}>
              <div>Player</div>
              <div className="hidden sm:block text-right">Buy-in</div>
              <div className="hidden sm:block text-right">Cash Out</div>
              <div className="text-right text-[#39FF14]">Game Profit</div>
            </div>
            <div className="divide-y divide-white/5">
              {ranked.map((p, i) => {
                if (!revealing) {
                  return (
                    <div key={p.name} className={ROW}>
                      <RowCells player={p} first={i === 0} />
                    </div>
                  );
                }
                const at = delays[i];
                const winner = i < winners;
                return (
                  <div key={p.name} ref={i === 0 ? topRowRef : undefined} className="relative">
                    {winner && (
                      <motion.span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-yellow-400/20 via-[#39FF14]/15 to-transparent"
                        style={{ boxShadow: "inset 0 0 26px rgba(250,204,21,0.55)" }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: [0, 1, 0.7, 0] }}
                        transition={{ delay: at, duration: 1.4, times: [0, 0.12, 0.6, 1] }}
                      />
                    )}
                    {/* Rows drop in from just above (never below or wider, so
                        the scroll container doesn't flash a scrollbar). */}
                    <motion.div
                      className={`relative ${ROW}`}
                      initial={{ opacity: 0, y: -10, scale: winner ? 0.85 : 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ delay: at, type: "spring", stiffness: 420, damping: 30 }}
                    >
                      <RowCells player={p} first={i === 0} revealAt={at} winner={winner} />
                    </motion.div>
                    <HiddenRow revealAt={at} drumroll={winner && i === 0} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
