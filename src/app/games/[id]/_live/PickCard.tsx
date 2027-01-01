"use client";

// Choosing one card: its number and its suit, in either order.

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { inkOf, SuitMark } from "@/components/vault/CardFace";
import { cardKey, rankLabel, SUITS, type Card, type Suit } from "@/lib/poker-hand";
import PlayingCard from "@/components/PlayingCard";
import { SUIT_WORDS } from "./cardSheet";
import ToolSheet from "./ToolSheet";

export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
export const KEY =
  "grid place-items-center rounded-[8px] bg-[#ECE6D8] text-[22px] font-bold text-[#15171A] transition-transform active:translate-y-px disabled:opacity-25 aria-pressed:shadow-[0_0_0_3px_#7DFF62]";

export default function PickCard({
  open,
  title,
  soFar,
  used,
  startSuit,
  onPick,
  onRemove,
  onClose,
}: {
  open: boolean;
  title: string;
  /** The rest of the same set of cards, with the empty spaces still to fill. */
  soFar: (Card | null)[] | null;
  used: Set<string>;
  startSuit: Suit | null;
  onPick: (card: Card) => void;
  onRemove: (() => void) | null;
  onClose: () => void;
}) {
  const [rank, setRank] = useState<number | null>(null);
  const [suit, setSuit] = useState<Suit | null>(startSuit);
  const taken = (r: number, s: Suit) => used.has(cardKey({ rank: r, suit: s }));
  const choose = (r: number | null, s: Suit | null) => {
    if (r !== null && s !== null) onPick({ rank: r, suit: s });
    else {
      setRank(r);
      setSuit(s);
    }
  };
  const next = soFar?.indexOf(null);
  return (
    <AnimatePresence>
      {open && (
        <ToolSheet title={title} onClose={onClose}>
          {soFar && (
            <div className="flex gap-2 pb-4 pt-0.5">
              {soFar.map((card, i) =>
                card ? (
                  <PlayingCard key={i} card={card} size="mini" still />
                ) : (
                  <span
                    key={i}
                    className={`h-[54px] w-10 rounded-[6px] ${i === next ? "shadow-[inset_0_0_0_2.5px_#7DFF62]" : "shadow-[inset_0_0_0_1.5px_#B98A4577]"}`}
                  />
                ),
              )}
            </div>
          )}
          <div role="group" aria-label="Number" className="grid grid-cols-7 gap-[7px] pt-1">
            {RANKS.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={rank === r}
                disabled={suit ? taken(r, suit) : SUITS.every((s) => taken(r, s))}
                onClick={() => choose(rank === r ? null : r, suit)}
                className={`${KEY} h-[52px]`}
              >
                {rankLabel(r)}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Suit" className="grid grid-cols-4 gap-[7px] pt-3.5">
            {SUITS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={suit === s}
                aria-label={SUIT_WORDS[s]}
                disabled={rank !== null && taken(rank, s)}
                onClick={() => choose(rank, suit === s ? null : s)}
                className={`${KEY} h-[62px]`}
                style={{ color: inkOf(s) }}
              >
                <SuitMark suit={s} size={30} />
              </button>
            ))}
          </div>
          {onRemove && (
            <button type="button" onClick={onRemove} className="mt-3 min-h-12 w-full text-[16px] font-semibold text-[#FF6F61]">
              Take this card off
            </button>
          )}
        </ToolSheet>
      )}
    </AnimatePresence>
  );
}
