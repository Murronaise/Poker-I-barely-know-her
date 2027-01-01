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
import PlayerAvatar from "@/components/PlayerAvatar";
import AchievementBurst from "@/components/AchievementBurst";
import { formatMoney } from "@/lib/money";
import { DRUMROLL_S, revealSchedule } from "@/lib/standings-reveal";
import type { PlayerState } from "./types";
import { GuestBadge } from "./PlayerRosterRows";

export type RankedPlayer = PlayerState & { net: number };

const ROW = "flex min-h-[62px] items-center gap-3 border-b border-white/[0.08] py-2";

function RowCells({
  player: p,
  place,
  revealAt,
  winner,
}: {
  player: RankedPlayer;
  place: number;
  /** Set while the reveal is running: when this row lands, in seconds. */
  revealAt?: number;
  winner: boolean;
}) {
  const money = formatMoney(p.net, { signed: true });
  const landing = winner && revealAt !== undefined;
  return (
    <>
      <span className="w-5 shrink-0 text-center text-[15px] font-semibold tabular-nums text-[#C9C4B8]">{place}</span>
      <span className={`shrink-0 rounded-full ${winner ? "shadow-[0_0_0_2px_#E8C98F]" : ""}`}>
        <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={42} festiveHat="none" />
      </span>
      <div className="min-w-0 flex-1">
        {/* The badge flows with the name, so a long name can't push it into the amount on a small phone. */}
        <p className="text-[17px] font-bold leading-tight [overflow-wrap:anywhere]">
          {p.name}
          {p.guest && (
            <span className="ml-2 inline-block align-middle">
              <GuestBadge />
            </span>
          )}
        </p>
        <p className="text-[14px] tabular-nums text-[#C9C4B8]">
          {formatMoney(p.buyIn, { short: true })} in, {formatMoney(p.cashOut || 0, { short: true })} out
        </p>
      </div>
      <div className={`whitespace-nowrap text-right text-[19px] font-bold tabular-nums ${p.net > 0 ? "text-[#7DFF62]" : p.net < 0 ? "text-[#FF6F61]" : "text-white"}`}>
        {landing ? (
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

/** A row that hasn't landed yet: their four cards, face down. */
function HiddenRow({ revealAt, drumroll }: { revealAt: number; drumroll: boolean }) {
  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center gap-3 pl-8"
      initial={{ opacity: 1 }}
      animate={{ opacity: 0 }}
      transition={{ delay: revealAt, duration: 0.15 }}
    >
      {drumroll ? (
        // The held breath: the top slot heats up and rattles.
        <motion.div
          className="h-8 flex-1 flex items-center px-4 rounded-lg border border-yellow-400/40 bg-yellow-400/10 text-xs font-bold text-yellow-400"
          initial={{ opacity: 0.25, boxShadow: "inset 0 0 0px rgba(232,201,143,0)" }}
          animate={{
            opacity: 1,
            boxShadow: "inset 0 0 22px rgba(232,201,143,0.55)",
            x: [0, -2, 2, -3, 3, -4, 4, -4, 4, 0],
          }}
          transition={{ delay: revealAt - DRUMROLL_S, duration: DRUMROLL_S, ease: "easeIn" }}
        >
          Drumroll…
        </motion.div>
      ) : (
        <span className="flex drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
          {[0, 1, 2, 3].map((n) => (
            <span key={n} className="card-back h-[39px] w-7 rounded-[4px] not-first:-ml-2" />
          ))}
        </span>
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
      <div className="relative isolate overflow-hidden" onClick={revealing ? onRevealDone : undefined} data-revealing={revealing || undefined}>
        {ranked.map((p, i) => {
          const winner = i < winners;
          // Level to the penny is the same place.
          const place = ranked.findIndex((q) => Math.round(q.net * 100) === Math.round(p.net * 100)) + 1;
          if (!revealing) {
            return (
              <div key={p.name} className={ROW}>
                <RowCells player={p} place={place} winner={winner && p.net > 0} />
              </div>
            );
          }
          const at = delays[i];
          return (
            <div key={p.name} ref={i === 0 ? topRowRef : undefined} className="relative">
              {winner && (
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#E8C98F]/20 via-[#7DFF62]/15 to-transparent"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: [0, 1, 0.7, 0] }}
                  transition={{ delay: at, duration: 1.4, times: [0, 0.12, 0.6, 1] }}
                />
              )}
              {/* Rows drop in from just above (never below or wider, so
                  the page doesn't flash a scrollbar). */}
              <motion.div
                className={ROW}
                initial={{ opacity: 0, y: -10, scale: winner ? 0.85 : 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: at, type: "spring", stiffness: 420, damping: 30 }}
              >
                <RowCells player={p} place={place} revealAt={at} winner={winner} />
              </motion.div>
              <HiddenRow revealAt={at} drumroll={winner && i === 0} />
            </div>
          );
        })}
      </div>
    </>
  );
}
