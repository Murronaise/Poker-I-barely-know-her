"use client";

// Bomb pots every so often. The host picks how far apart, and the table says
// when one's due. Kept on the host's phone, so a reload doesn't lose it.

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Picture from "@/components/Picture";
import { playSound } from "@/lib/sound-pack";
import { BOMB_MINUTES, readBombPots, startBombPots, type BombPots } from "@/lib/table-tools";
import { PILL, PILL_OFF, PILL_ON } from "./cardSheet";
import ToolSheet, { DO_IT } from "./ToolSheet";

const keyFor = (gameId: string) => `poker:bomb-pots:${gameId}`;

export type BombPotControl = {
  on: BombPots | null;
  due: boolean;
  minutesLeft: number;
  start: (everyMin: number) => void;
  stop: () => void;
};

/** `playing`: false once the game's over, so nothing goes off on the results screen. */
export function useBombPots(gameId: string, playing: boolean): BombPotControl {
  const [now, setNow] = useState(() => Date.now());
  const [on, setOn] = useState<BombPots | null>(() => {
    try {
      return readBombPots(localStorage.getItem(keyFor(gameId)), Date.now());
    } catch {
      return null;
    }
  });
  const due = playing && on !== null && now >= on.dueAt;

  useEffect(() => {
    if (!on || due || !playing) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on, due, playing]);

  // Once for each bomb pot, however often the table redraws.
  const rang = useRef(0);
  useEffect(() => {
    if (!on || !due || rang.current === on.dueAt) return;
    rang.current = on.dueAt;
    playSound("level");
    navigator.vibrate?.([80, 60, 80, 60, 200]);
  }, [on, due]);

  const save = useCallback(
    (next: BombPots | null) => {
      setNow(Date.now());
      setOn(next);
      try {
        if (next) localStorage.setItem(keyFor(gameId), JSON.stringify(next));
        else localStorage.removeItem(keyFor(gameId));
      } catch {
        // It still works until the page is reloaded.
      }
    },
    [gameId],
  );
  const start = useCallback((everyMin: number) => save(startBombPots(everyMin, Date.now())), [save]);
  const stop = useCallback(() => save(null), [save]);
  return { on, due, minutesLeft: on ? Math.max(0, Math.ceil((on.dueAt - now) / 60_000)) : 0, start, stop };
}

/** Across the top of the table when one's due. It stays until somebody answers it. */
export function BombPotBanner({ bombs }: { bombs: BombPotControl }) {
  const still = !!useReducedMotion();
  return (
    <AnimatePresence>
      {bombs.due && bombs.on && (
        <motion.section
          role="alert"
          aria-label="Bomb pot"
          initial={still ? false : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="shrink-0 overflow-hidden border-b border-orange-400/40 bg-[linear-gradient(100deg,rgba(251,146,60,0.28),rgba(60,20,5,0.85)_70%)]"
        >
          <div className="flex items-center gap-3 px-3 py-2.5">
            <motion.div initial={still ? false : { rotate: -14, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 9 }} className="shrink-0">
              <Picture name="bomb" eager className="h-auto w-[84px]" />
            </motion.div>
            <div className="min-w-0 flex-1">
              <p className="text-xl font-black leading-tight text-white">Bomb pot!</p>
              <p className="text-sm leading-snug text-orange-100/85">Everyone puts in the same, then straight to the flop.</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => bombs.start(bombs.on!.everyMin)} className="min-h-11 rounded-xl bg-orange-400 px-4 text-sm font-black text-black transition-transform active:translate-y-px">
                  Done. Next in {bombs.on.everyMin} min
                </button>
                <button type="button" onClick={bombs.stop} className={`${PILL} min-h-11 ${PILL_OFF}`}>No more tonight</button>
              </div>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export function BombPotSheet({ bombs, onClose }: { bombs: BombPotControl; onClose: () => void }) {
  const [every, setEvery] = useState(bombs.on?.everyMin ?? 45);
  return (
    <ToolSheet title="Bomb pots" onClose={onClose}>
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-white/80">
          One big hand every so often. Everyone puts in the same amount before the cards come out, nobody bets before the flop, and nobody&apos;s
          allowed to be boring. The table says when it&apos;s time.
        </p>
        <Picture name="bomb" eager className="h-auto w-28 shrink-0" />
      </div>
      <div role="group" aria-label="How often" className="mt-4 grid grid-cols-4 gap-2">
        {BOMB_MINUTES.map((n) => (
          <button key={n} type="button" aria-pressed={every === n} onClick={() => setEvery(n)} className={`${PILL} min-h-14 flex-col justify-center !gap-0 tabular-nums ${every === n ? PILL_ON : PILL_OFF}`}>
            <span className="text-lg font-black leading-tight">{n}</span>
            <span className="text-xs">min</span>
          </button>
        ))}
      </div>
      <p role="status" className="mt-3 text-center text-sm font-bold text-orange-200">
        {bombs.on ? (bombs.due ? "One's due now." : `Next one in ${bombs.minutesLeft} min.`) : ""}
      </p>
      <button
        type="button"
        onClick={() => {
          bombs.start(every);
          onClose();
        }}
        className={`${DO_IT} mt-3`}
      >
        {bombs.on ? `Start again: one in ${every} min` : `Start: first one in ${every} min`}
      </button>
      {bombs.on && (
        <button
          type="button"
          onClick={() => {
            bombs.stop();
            onClose();
          }}
          className={`${PILL} mt-2.5 min-h-12 w-full justify-center ${PILL_OFF}`}
        >
          No more bomb pots
        </button>
      )}
    </ToolSheet>
  );
}
