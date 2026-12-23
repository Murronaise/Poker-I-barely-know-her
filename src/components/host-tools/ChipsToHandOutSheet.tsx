"use client";

// "Chips to hand out": what to give each player for their buy-in, by colour. Opened
// from the new game's buy-in and from the live table (for rebuys too).
//
// The working-out is in chips-to-hand-out.ts, tested. Chip values are the ones the
// chip counter remembers, and can be changed here with the same editor.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, ChevronDown, X } from "lucide-react";
import { DOCK, PILL, PILL_OFF, PILL_ON, SHEET } from "@/app/games/[id]/_live/cardSheet";
import type { ChipDenom } from "@/lib/chip-count";
import { chipsToHandOut, loadChipsOwned, rememberChipsOwned, type ChipMap } from "@/lib/chips-to-hand-out";
import { formatMoney, formatMoneyPence } from "@/lib/money";
import { ChipSetEditor, ChipSwatch, CountInput } from "./ChipCounter";

export default function ChipsToHandOutSheet({
  chipSet,
  onChipSetChange,
  amounts,
  players,
  onClose,
}: {
  chipSet: ChipDenom[];
  onChipSetChange: (next: ChipDenom[]) => void;
  /** Pounds to choose from, the usual buy-in first. */
  amounts: number[];
  players: number;
  onClose: () => void;
}) {
  const reduceMotion = !!useReducedMotion();
  const [pounds, setPounds] = useState(amounts[0]);
  const [owned, setOwned] = useState<ChipMap>(loadChipsOwned);
  const [open, setOpen] = useState<"values" | "owned" | null>(null);
  const { chips, shortPence } = chipsToHandOut(chipSet, Math.round(pounds * 100), players, owned);
  const total = chips.reduce((sum, c) => sum + c.count, 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const setOwnedCount = (id: string, n: number | undefined) => {
    const next = { ...owned };
    if (n === undefined) delete next[id];
    else next[id] = n;
    setOwned(next);
    rememberChipsOwned(next);
  };

  const section = (which: "values" | "owned", label: string) => (
    <button
      type="button"
      aria-expanded={open === which}
      onClick={() => setOpen(open === which ? null : which)}
      className="flex min-h-11 w-full items-center justify-between gap-2 px-1 text-left text-[14px] font-bold text-white/80 hover:text-white transition-colors"
    >
      {label}
      <ChevronDown size={16} aria-hidden className={`shrink-0 transition-transform ${open === which ? "rotate-180" : ""}`} />
    </button>
  );

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hand-out-title"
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
        <div className="shrink-0 flex items-center pl-3.5 pr-1 pt-1.5">
          <h2 id="hand-out-title" className="mr-auto text-[17px] font-black tracking-tight">
            Chips to hand out
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white/60 hover:bg-black/30 hover:text-white transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-2">
          {amounts.length > 1 && (
            <div className="mb-2 flex gap-1.5" role="group" aria-label="Amount">
              {amounts.map((a) => (
                <button
                  key={a}
                  type="button"
                  aria-pressed={a === pounds}
                  onClick={() => setPounds(a)}
                  className={`${PILL} flex-1 justify-center tabular-nums ${a === pounds ? PILL_ON : PILL_OFF}`}
                >
                  {formatMoney(a, { short: true })}
                </button>
              ))}
            </div>
          )}

          <ul className="flex flex-col divide-y divide-white/[0.06] rounded-2xl border border-white/[0.07] bg-[#050709]/60 px-3 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)]">
            {chips.map(({ denom, count }) => (
              <li key={denom.id} className="flex items-center gap-3 py-2">
                <ChipSwatch color={denom.color} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-bold">{denom.label}</span>
                  <span className="block text-[13px] tabular-nums text-white/65">{formatMoneyPence(denom.pence)} each</span>
                </span>
                <span className="text-2xl font-black tabular-nums text-[#39FF14]">
                  <span className="text-base text-white/60">×</span> {count}
                </span>
              </li>
            ))}
            {chips.length === 0 && (
              <li className="py-4 text-center text-[14px] text-white/70">Every chip is worth more than this. Check the values below.</li>
            )}
          </ul>

          {shortPence > 0 && chips.length > 0 && (
            <p className="mt-2 flex items-start gap-2 rounded-xl border border-amber-300/40 bg-amber-400/10 px-3 py-2.5 text-[13px] text-amber-100">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
              <span>
                That&apos;s <b>{formatMoneyPence(shortPence)}</b> short each. Make some of the chips worth more, or check how many
                you&apos;ve got.
              </span>
            </p>
          )}

          <div className="mt-2 divide-y divide-white/[0.06]">
            <div>
              {section("owned", "Running short of a colour?")}
              {open === "owned" && (
                <div className="pb-3">
                  <p className="mb-2 px-1 text-[13px] text-white/70">
                    Put in how many you own altogether, and it&apos;ll share them between {players}. Leave a colour blank if you&apos;ve plenty.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {chipSet.map((d) => (
                      <CountInput key={d.id} denom={d} value={owned[d.id]} onChange={(n) => setOwnedCount(d.id, n)} />
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div>
              {section("values", "Change what the chips are worth")}
              {open === "values" && (
                <div className="pb-3">
                  <ChipSetEditor set={chipSet} onChange={onChipSetChange} />
                </div>
              )}
            </div>
          </div>
        </div>

        {total > 0 && (
          <p className={`${DOCK} text-[14px] text-white/80`} role="status">
            <b className="text-white">{total} chips each</b>, worth {formatMoneyPence(Math.round(pounds * 100) - shortPence)}.
          </p>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
