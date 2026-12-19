"use client";

// HH1: the picker that opens when a player taps a hole-card or board-card
// slot in the hand helper. One grid, suits as rows and ranks as columns, so
// a card is one tap — speed matters here, this gets used mid-hand.

import { motion } from "framer-motion";
import { X } from "lucide-react";
import { SUITS, cardKey, rankLabel, suitSymbol, type Card, type Suit } from "@/lib/poker-hand";

const RANKS = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const RED_SUITS = new Set<Suit>(["h", "d"]);

export default function CardPickerSheet({
  title,
  usedKeys,
  onPick,
  onClose,
}: {
  title: string;
  /** Cards already placed elsewhere (hole + board), excluding the slot being edited. */
  usedKeys: Set<string>;
  onPick: (card: Card) => void;
  onClose: () => void;
}) {
  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-picker-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-md bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 text-white/50 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-white/5 transition-colors"
        >
          <X size={18} />
        </button>
        <h2 id="card-picker-title" className="text-sm font-black uppercase tracking-widest text-white/70 pr-10">
          {title}
        </h2>

        <div className="mt-3 flex flex-col gap-1">
          {SUITS.map((suit) => (
            <div key={suit} className="flex items-center gap-1">
              <span
                className="w-6 text-center shrink-0 text-base"
                style={{ color: RED_SUITS.has(suit) ? "#e24d6a" : "rgba(255,255,255,0.55)" }}
              >
                {suitSymbol(suit)}
              </span>
              <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-[3px] flex-1">
                {RANKS.map((rank) => {
                  const card: Card = { rank, suit };
                  const used = usedKeys.has(cardKey(card));
                  return (
                    <button
                      key={rank}
                      type="button"
                      disabled={used}
                      onClick={() => onPick(card)}
                      className={`aspect-[2/3] rounded-[5px] flex items-center justify-center text-[11px] font-black border transition-colors ${
                        used
                          ? "bg-white/[0.02] border-white/5 text-white/15 cursor-default"
                          : "bg-white/[0.06] border-white/10 text-white/85 hover:bg-[#39FF14]/15 hover:border-[#39FF14]/50 active:bg-[#39FF14]/25"
                      }`}
                      style={!used && RED_SUITS.has(suit) ? { color: "#e24d6a" } : undefined}
                      aria-label={`${rankLabel(rank)} of ${suit}`}
                    >
                      {rankLabel(rank)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}
