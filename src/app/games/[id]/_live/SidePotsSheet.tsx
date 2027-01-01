"use client";

// "Side pots": people are all in for different amounts, so who can win what? The host
// puts in what each player has bet on the hand, taps who won each pot, and it says
// how much to push to whom. Nothing here touches the game's money.
//
// The sums are in side-pots.ts, tested. LiveGameBoard holds the draft, so closing
// this half way loses nothing.

import { symbolHere } from "@/lib/groups/settings";
import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Check, RotateCcw, Undo2, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoneyPence } from "@/lib/money";
import { payOut, penceFromText, splitPots, winnersOf } from "@/lib/side-pots";
import { playSound } from "@/lib/sound-pack";
import { DOCK, PILL, PILL_OFF, PILL_ON, SHEET } from "./cardSheet";

export type SidePotsDraft = {
  /** What's typed in each player's box. */
  bets: Record<string, string>;
  folded: string[];
  /** Pot key -> who won it. More than one is a split. */
  won: Record<string, string[]>;
};

export const createSidePotsDraft = (): SidePotsDraft => ({ bets: {}, folded: [], won: {} });

const toggled = (list: string[], name: string) =>
  list.includes(name) ? list.filter((n) => n !== name) : [...list, name];

export default function SidePotsSheet({
  draft,
  onDraftChange,
  players,
  smallestChipPence,
  onClose,
}: {
  draft: SidePotsDraft;
  onDraftChange: (next: SidePotsDraft) => void;
  players: { name: string; avatar_url?: string }[];
  /** A split can't be finer than the smallest chip on the table. */
  smallestChipPence: number;
  onClose: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const split = useMemo(
    () =>
      splitPots(
        players.map((p) => ({
          name: p.name,
          pence: penceFromText(draft.bets[p.name] ?? "") ?? 0,
          folded: draft.folded.includes(p.name),
        })),
      ),
    [players, draft.bets, draft.folded],
  );
  const paid = payOut(split, draft.won, smallestChipPence);
  const started = Object.values(draft.bets).some((t) => t !== "") || draft.folded.length > 0;
  const ready = split.pots.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pickWinner = (key: string, name: string) => {
    const won = { ...draft.won, [key]: toggled(draft.won[key] ?? [], name) };
    navigator.vibrate?.(8);
    onDraftChange({ ...draft, won });
    if (!paid.done && payOut(split, won, smallestChipPence).done) playSound("balanced");
  };

  // On <body>: the page's own layer sits under the site's top bar (see CountUpSheet).
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="side-pots-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={reduceMotion ? false : { y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className={`${SHEET} max-h-[94%] md:max-h-full md:max-w-md`}
      >
        <div className="shrink-0 flex items-center gap-1.5 pl-3.5 pr-1 pt-1.5">
          <h2 id="side-pots-title" className="mr-auto text-[17px] font-black tracking-tight">
            Side pots
          </h2>
          {started && (
            <button type="button" onClick={() => onDraftChange(createSidePotsDraft())} className={`${PILL} ${PILL_OFF}`}>
              <RotateCcw size={14} /> Start again
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white/60 hover:bg-black/30 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-3">
          <p className="px-1 text-[13px] leading-snug text-white/70">
            What has each player put in on this hand, altogether? Leave out anyone who didn&apos;t play it.
          </p>

          <ul className="mt-2 flex flex-col gap-1.5">
            {players.map((p) => {
              const text = draft.bets[p.name] ?? "";
              const folded = draft.folded.includes(p.name);
              const wrong = text !== "" && penceFromText(text) === null;
              return (
                <li
                  key={p.name}
                  className={`flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#070909]/60 p-1.5 pl-2 transition-opacity ${folded ? "opacity-60" : ""}`}
                >
                  <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={28} className="shrink-0 rounded-full" />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{p.name}</span>
                  <button
                    type="button"
                    aria-pressed={folded}
                    aria-label={`${p.name} folded`}
                    onClick={() => onDraftChange({ ...draft, folded: toggled(draft.folded, p.name) })}
                    className={`${PILL} ${folded ? "border-white/40 bg-white/15 text-white" : PILL_OFF}`}
                  >
                    Folded
                  </button>
                  <div className="relative w-[92px] shrink-0">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-white/60">{symbolHere()}</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`${p.name} put in, in pounds`}
                      aria-invalid={wrong}
                      value={text}
                      placeholder="0"
                      onChange={(e) => onDraftChange({ ...draft, bets: { ...draft.bets, [p.name]: e.target.value } })}
                      onFocus={(e) => e.target.select()}
                      className={`h-11 w-full rounded-xl border bg-black/50 pl-6 pr-2.5 text-right text-base font-black tabular-nums focus:outline-none focus:ring-1 ${
                        wrong
                          ? "border-red-500/70 text-red-400 focus:ring-red-500"
                          : "border-white/10 focus:border-[#7DFF62] focus:ring-[#7DFF62]"
                      }`}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          {ready && (
            <div className="mt-3 flex flex-col gap-2">
              {split.pots.map((pot, i) => {
                const winners = winnersOf(pot, draft.won);
                const only = pot.players.length === 1;
                return (
                  <section
                    key={pot.key}
                    aria-label={i === 0 ? "Main pot" : `Side pot ${i}`}
                    className="rounded-2xl border border-amber-300/25 bg-[linear-gradient(180deg,rgba(252,211,77,0.09),rgba(5,7,9,0.6))] p-3"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-[15px] font-black">
                        {i === 0 ? "Main pot" : split.pots.length === 2 ? "Side pot" : `Side pot ${i}`}
                      </h3>
                      <span className="text-xl font-black tabular-nums text-amber-200">{formatMoneyPence(pot.pence)}</span>
                    </div>
                    {only ? (
                      <p className="mt-1 text-[13px] text-white/75">{pot.players[0]} wins it. Nobody else is in for this much.</p>
                    ) : (
                      <>
                        <p className="mt-0.5 text-[13px] text-white/70">
                          {winners.length > 1 ? "Split between them." : winners.length === 1 ? "Tap another if it's a tie." : "Who won it?"}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {pot.players.map((name) => {
                            const on = winners.includes(name);
                            return (
                              <button
                                key={name}
                                type="button"
                                aria-pressed={on}
                                onClick={() => pickWinner(pot.key, name)}
                                className={`${PILL} max-w-full ${on ? PILL_ON : PILL_OFF}`}
                              >
                                {on && <Check size={14} className="shrink-0" />}
                                <span className="truncate">{name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}
                  </section>
                );
              })}
              {split.back && (
                <p className="flex items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2.5 text-[13px] text-cyan-100">
                  <Undo2 size={15} className="shrink-0 text-cyan-300" aria-hidden />
                  <span>
                    <b>{formatMoneyPence(split.back.pence)}</b> goes straight back to <b>{split.back.name}</b>. Nobody matched it.
                  </span>
                </p>
              )}
            </div>
          )}
        </div>

        {paid.done && (
          <div className={DOCK} role="status">
            <h3 className="pt-1 text-[13px] font-bold text-white/70">Push the chips to</h3>
            <ul className="mt-1 max-h-40 overflow-y-auto">
              {paid.each.map((e) => (
                <li key={e.name} className="flex items-baseline justify-between gap-3 py-0.5">
                  <span className="truncate text-[15px] font-bold">{e.name}</span>
                  <span className="text-lg font-black tabular-nums text-[#7DFF62]">{formatMoneyPence(e.pence)}</span>
                </li>
              ))}
            </ul>
            {paid.oddPence > 0 && (
              <p className="mt-1 text-[13px] text-white/70">
                {formatMoneyPence(paid.oddPence)} won&apos;t split. It goes to the winner nearest the dealer&apos;s left.
              </p>
            )}
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
