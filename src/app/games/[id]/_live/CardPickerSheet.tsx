"use client";

// HH1: the picker that opens when a player taps a hole-card or board-card
// slot in the hand helper. Two short steps — pick a suit, then a rank for
// that suit — instead of one 52-card grid with 4 near-identical rows; this
// also means only 13 buttons are ever on screen at once, so they can be much
// bigger and easier to hit mid-hand.

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, Club, Diamond, Heart, Spade, X } from "lucide-react";
import { cardKey, rankLabel, type Card, type Suit } from "@/lib/poker-hand";
import PlayingCard from "./PlayingCard";

// Ascending — 2 through Ace — matching how ranks read everywhere else in
// this UI. (poker-hand.ts's own rank numbers are unaffected: 14 still means
// Ace there, this is purely display order.)
const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
const RED_SUITS = new Set<Suit>(["h", "d"]);

const SUIT_INFO: Record<Suit, { name: string; Icon: typeof Spade; color: string; glow: string }> = {
  s: { name: "Spades", Icon: Spade, color: "#e8eaf0", glow: "rgba(232,234,240,0.35)" },
  c: { name: "Clubs", Icon: Club, color: "#22d3ee", glow: "rgba(34,211,238,0.35)" },
  h: { name: "Hearts", Icon: Heart, color: "#e24d6a", glow: "rgba(226,77,106,0.4)" },
  d: { name: "Diamonds", Icon: Diamond, color: "#e24d6a", glow: "rgba(226,77,106,0.4)" },
};
const SUIT_ORDER: Suit[] = ["s", "h", "d", "c"];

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
  const [suit, setSuit] = useState<Suit | null>(null);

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
        className="w-full md:max-w-md bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative overflow-hidden"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 text-white/50 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-white/5 transition-colors"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-1 pr-10 min-h-[22px]">
          <AnimatePresence initial={false}>
            {suit && (
              <motion.button
                key="back"
                type="button"
                onClick={() => setSuit(null)}
                aria-label="Back to suits"
                initial={{ opacity: 0, x: -6, width: 0 }}
                animate={{ opacity: 1, x: 0, width: "auto" }}
                exit={{ opacity: 0, x: -6, width: 0 }}
                className="text-white/50 hover:text-white inline-flex items-center justify-center w-7 h-7 -ml-1 rounded-md hover:bg-white/5 transition-colors shrink-0 overflow-hidden"
              >
                <ChevronLeft size={16} />
              </motion.button>
            )}
          </AnimatePresence>
          <h2 id="card-picker-title" className="text-sm font-black uppercase tracking-widest text-white/70">
            {suit ? `${title} — ${SUIT_INFO[suit].name}` : title}
          </h2>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {!suit ? (
            <motion.div
              key="suits"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.16 }}
              className="mt-3 grid grid-cols-2 gap-2.5"
            >
              {SUIT_ORDER.map((s) => {
                const info = SUIT_INFO[s];
                const Icon = info.Icon;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSuit(s)}
                    className="group aspect-[4/3] rounded-2xl border border-white/10 bg-white/[0.04] flex flex-col items-center justify-center gap-1.5 transition-all hover:bg-white/[0.08] hover:border-white/20 active:scale-[0.97]"
                    style={{ ["--glow" as string]: info.glow }}
                    onFocus={(e) => (e.currentTarget.style.boxShadow = `0 0 24px var(--glow)`)}
                    onMouseEnter={(e) => (e.currentTarget.style.boxShadow = `0 0 24px var(--glow)`)}
                    onMouseLeave={(e) => (e.currentTarget.style.boxShadow = "none")}
                    aria-label={info.name}
                  >
                    <Icon size={34} style={{ color: info.color }} fill={info.color} strokeWidth={1} />
                    <span className="text-xs font-black uppercase tracking-widest text-white/70 group-hover:text-white/90">
                      {info.name}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          ) : (
            <motion.div
              key="ranks"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12 }}
              transition={{ duration: 0.16 }}
              className="mt-3 grid grid-cols-5 gap-2 place-items-center"
            >
              {RANKS.map((rank) => {
                const card: Card = { rank, suit };
                const used = usedKeys.has(cardKey(card));
                return (
                  <PlayingCard
                    key={rank}
                    card={card}
                    size="sm"
                    disabled={used}
                    onClick={used ? undefined : () => onPick(card)}
                    label={used ? `${rankLabel(rank)} of ${suit} already used` : `${rankLabel(rank)} of ${suit}`}
                  />
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
