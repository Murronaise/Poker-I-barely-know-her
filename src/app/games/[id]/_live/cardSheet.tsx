"use client";

// The pieces the two card sheets share: the Hand Helper (your own cards, just
// for you) and "Who wins?" (cards everyone has turned over).

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cardKey, HandCategory, rankWord, type Card, type OmahaTrap, type Suit } from "@/lib/poker-hand";
import PlayingCard, { type CardSize } from "@/components/PlayingCard";

const SUIT_WORDS: Record<Suit, string> = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };
export const cardName = (card: Card) => `${rankWord(card.rank)} of ${SUIT_WORDS[card.suit]}`;

/** Each type of hand mid-sentence, and what to call one that beats yours when you have the same type. */
export const HAND_WORDS: Record<HandCategory, { plain: string; better: string }> = {
  [HandCategory.HighCard]: { plain: "a high card", better: "a higher card" },
  [HandCategory.Pair]: { plain: "a pair", better: "a bigger pair" },
  [HandCategory.TwoPair]: { plain: "two pair", better: "a better two pair" },
  [HandCategory.ThreeOfAKind]: { plain: "three of a kind", better: "a better three of a kind" },
  [HandCategory.Straight]: { plain: "a straight", better: "a higher straight" },
  [HandCategory.Flush]: { plain: "a flush", better: "a higher flush" },
  [HandCategory.FullHouse]: { plain: "a full house", better: "a bigger full house" },
  [HandCategory.FourOfAKind]: { plain: "four of a kind", better: "a bigger four of a kind" },
  [HandCategory.StraightFlush]: { plain: "a straight flush", better: "a higher straight flush" },
};

const OWN_CARDS_USED = ["none", "only one", "two", "three", "all four"];

/** "Looks like a flush, but isn't": the classic Omaha mistake, spelled out. */
export function TrapNote({ trap, whose, className = "" }: { trap: OmahaTrap; whose: "your" | "their"; className?: string }) {
  const reduceMotion = !!useReducedMotion();
  return (
    <motion.p
      initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className={`rounded-xl border border-amber-400/45 bg-amber-400/10 px-3 py-2 text-sm leading-snug text-white/85 ${className}`}
    >
      <b className="font-black text-amber-300">Looks like {HAND_WORDS[trap.category].plain}, but isn&apos;t.</b> It would use{" "}
      {OWN_CARDS_USED[trap.ownCards]} of {whose} own cards. In Omaha it&apos;s always exactly two.
    </motion.p>
  );
}

export const PILL =
  "inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 text-[13px] font-bold transition-colors active:translate-y-px";
export const PILL_OFF =
  "border-white/10 bg-black/40 text-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_0_rgba(0,0,0,0.45)] hover:border-white/25 hover:text-white";
export const PILL_ON = "border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] shadow-[inset_0_2px_5px_rgba(0,0,0,0.5)]";

/** The same dark padded rail round a felt face as the other live-table sheets. Width and height are the caller's. */
export const SHEET =
  "relative isolate flex w-full flex-col overflow-hidden bg-[#0a0d0b] bg-[radial-gradient(ellipse_at_50%_0%,rgba(22,101,52,0.36),rgba(8,30,17,0.45)_50%,rgba(0,0,0,0.6))] border-[5px] border-b-0 md:border-b-[5px] border-[#14100c] rounded-t-[1.75rem] md:rounded-[1.75rem] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_-10px_50px_rgba(0,0,0,0.6)]";

/** Where the cards sit, sunk into the felt. */
export const TRAY =
  "shrink-0 mx-2.5 mt-1.5 rounded-2xl border border-white/[0.07] bg-black/40 px-3 pt-2 pb-3 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)] max-[359px]:mx-1 max-[359px]:px-1.5";

/** The strip along the bottom with the suits on it. `relative`: SuitPicker's cards rise from its top edge. */
export const DOCK =
  "relative z-10 shrink-0 border-t border-dashed border-white/10 bg-[#08120c] px-3.5 pt-1.5 pb-[calc(0.9rem+env(safe-area-inset-bottom))]";

export function DockButton({ onClick, danger, children }: { onClick: () => void; danger?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${PILL} shrink-0 ${danger ? "border-red-500/35 bg-red-500/10 text-red-300 hover:bg-red-500/20" : PILL_OFF}`}
    >
      {children}
    </button>
  );
}

/** Takes the suits' place once every card is in. The same height, so nothing moves under your thumb. */
export function NextHandButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-[60px] w-full rounded-2xl border-2 border-[#39FF14]/50 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-sm font-black uppercase tracking-widest text-[#39FF14] shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_4px_0_rgba(0,0,0,0.5)] transition-all hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] active:translate-y-px"
    >
      Next hand
    </button>
  );
}

/** One space for a card, empty or filled. */
export function CardSpace({
  card,
  size = "slot",
  covered = false,
  selected,
  lit,
  faded,
  label,
  onClick,
  className = "",
}: {
  card: Card | null;
  size?: CardSize;
  /** Turned face down. */
  covered?: boolean;
  /** The space the next card goes in. */
  selected: boolean;
  /** One of the five cards that make the hand. */
  lit?: boolean;
  faded?: boolean;
  label: string;
  onClick?: () => void;
  className?: string;
}) {
  const reduceMotion = !!useReducedMotion();
  const ring = selected
    ? `ring-2 ring-[#39FF14] ${card ? "ring-offset-2 ring-offset-[#0b1710]" : ""}`
    : lit
      ? "ring-[2.5px] ring-[#39FF14]"
      : "";
  return (
    <motion.span
      // A new card is a new element, so it drops in with its face already
      // showing, or already face down if you're covered.
      key={card ? cardKey(card) : "empty"}
      initial={reduceMotion || !card ? false : { y: -14, rotate: -7 }}
      animate={{ y: 0, rotate: 0 }}
      transition={{ type: "spring", damping: 14, stiffness: 420 }}
      className={`relative inline-flex shrink-0 [perspective:400px] ${className}`}
    >
      <PlayingCard
        card={card}
        size={size}
        still
        onClick={onClick}
        dimmed={faded || (!card && !onClick)}
        label={label}
        className={ring}
      />
      {card && (
        <motion.span
          aria-hidden
          initial={false}
          animate={reduceMotion ? { opacity: covered ? 1 : 0 } : { rotateY: covered ? 0 : 90 }}
          transition={{ duration: reduceMotion ? 0 : 0.16, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 rounded-[8px] border-[3px] border-[#e9efe9] bg-[repeating-linear-gradient(45deg,#14532d_0_5px,#0f3f22_5px_10px)] shadow-[0_2px_0_rgba(0,0,0,0.45)]"
        />
      )}
    </motion.span>
  );
}
