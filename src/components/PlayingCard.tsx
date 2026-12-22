"use client";

// HH1: a face-up playing card (or an empty/placeholder slot), used by the
// Hand Helper, "Who wins?" and their card picker, and for the Hand of the
// Night on a game's results. Visually a
// companion to DealAnimation's card BACK: same rounded corners and neon
// green frame, but face up with a real rank + suit so it reads instantly at
// a glance during a live hand. Felt-and-rail redesign: face-up cards sit on
// the felt with a dealt-card drop shadow; empty slots are sunk, stitched card
// spots, the next fillable one seamed in green.
//
// DIMS below must stay in sync with SuitPicker's Flyout, which
// hardcodes the "lg" size (56 x 78) to position its magnified preview.

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cardKey, rankLabel, suitSymbol, type Card } from "@/lib/poker-hand";

const RED_SUITS = new Set(["h", "d"]);

export type CardSize = "sm" | "mini" | "md" | "slot" | "lg";

const DIMS: Record<CardSize, { w: number; h: number }> = {
  sm: { w: 34, h: 47 },
  mini: { w: 40, h: 54 },
  md: { w: 44, h: 61 },
  slot: { w: 50, h: 66 },
  lg: { w: 56, h: 78 },
};

export default function PlayingCard({
  card,
  size = "md",
  onClick,
  disabled,
  dimmed,
  label,
  still,
  className = "",
}: {
  card: Card | null;
  size?: CardSize;
  onClick?: () => void;
  disabled?: boolean;
  /** Greys the card out without removing it (e.g. a board slot not reached yet). */
  dimmed?: boolean;
  label?: string;
  /** Swap one card for another at once. The usual flip waits for the old card to go, which leaves it blank while a finger slides past. */
  still?: boolean;
  className?: string;
}) {
  const reduceMotion = !!useReducedMotion();
  const { w, h } = DIMS[size];
  const interactive = !!onClick && !disabled;
  const red = card ? RED_SUITS.has(card.suit) : false;

  const faded = disabled || dimmed;

  // Face-up look: an ivory card dealt onto the felt — a soft top sheen plus a
  // faint printed inner frame, like the border on a real card face.
  const sheen = card && (
    <>
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-1/2 rounded-t-[7px] pointer-events-none"
        style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.6), rgba(255,255,255,0))" }}
      />
      <span
        aria-hidden
        className="absolute inset-[2.5px] rounded-[5px] pointer-events-none"
        style={{ boxShadow: "inset 0 0 0 1px rgba(20,23,28,0.08)" }}
      />
    </>
  );

  const ink = { color: red ? "#c81e3e" : "#14171c" };
  const face = card && (
    <>
      <span style={{ fontSize: w * 0.36, fontWeight: 900, filter: "drop-shadow(0 1px 0.5px rgba(0,0,0,0.2))" }}>
        {rankLabel(card.rank)}
      </span>
      <span
        style={{
          fontSize: w * 0.32,
          marginTop: -2,
          filter: `drop-shadow(0 1px 1px ${red ? "rgba(200,30,62,0.35)" : "rgba(0,0,0,0.3)"})`,
        }}
      >
        {suitSymbol(card.suit)}
      </span>
    </>
  );

  const content = still && card ? (
    <span className="relative flex flex-col items-center justify-center leading-none" style={ink}>
      {face}
    </span>
  ) : (
    <AnimatePresence mode="wait" initial={false}>
      {card ? (
        <motion.span
          key={cardKey(card)}
          className="relative flex flex-col items-center justify-center leading-none"
          initial={reduceMotion ? false : { scale: 0.4, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
          transition={{ type: "spring", damping: 16, stiffness: 340 }}
          style={ink}
        >
          {face}
        </motion.span>
      ) : (
        <motion.span
          key="empty"
          className={`font-light ${interactive ? "text-[#39FF14]/70 drop-shadow-[0_0_6px_rgba(57,255,20,0.5)]" : "text-white/15"}`}
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{ fontSize: w * 0.4 }}
        >
          +
        </motion.span>
      )}
    </AnimatePresence>
  );

  const sharedStyle = {
    width: w,
    height: h,
    background: card
      ? "linear-gradient(160deg, #fdfdf9 0%, #efefe7 45%, #dcdcd2 100%)"
      : interactive
        ? "radial-gradient(ellipse at 50% 30%, rgba(57,255,20,0.08), rgba(0,0,0,0.45) 75%)"
        : "rgba(0,0,0,0.35)",
    // Empty slots are sunk "card spots" stitched into the felt; the one you
    // can fill next gets a green seam.
    border: card
      ? "1.5px solid rgba(0,0,0,0.2)"
      : interactive
        ? "1.5px dashed rgba(57,255,20,0.45)"
        : "1.5px dashed rgba(255,255,255,0.14)",
    opacity: faded ? 0.4 : 1,
  } as const;

  const shadowClass = card
    ? faded
      ? "shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
      : interactive
        ? "shadow-[0_2px_0_rgba(0,0,0,0.45),0_6px_12px_-2px_rgba(0,0,0,0.6)] transition-shadow duration-150 hover:shadow-[0_2px_0_rgba(0,0,0,0.45),0_6px_14px_-2px_rgba(0,0,0,0.6),0_0_18px_rgba(57,255,20,0.4)]"
        : "shadow-[0_2px_0_rgba(0,0,0,0.45),0_6px_12px_-2px_rgba(0,0,0,0.6)]"
    : interactive
      ? "shadow-[inset_0_2px_6px_rgba(0,0,0,0.65),0_0_12px_rgba(57,255,20,0.12)] transition-shadow duration-150 hover:shadow-[inset_0_2px_6px_rgba(0,0,0,0.65),0_0_18px_rgba(57,255,20,0.3)]"
      : "shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)]";

  if (!interactive) {
    return (
      <div
        aria-label={label ?? (card ? `${rankLabel(card.rank)} of ${card.suit}` : "Empty card slot")}
        className={`relative shrink-0 rounded-[8px] overflow-hidden flex items-center justify-center select-none ${shadowClass} ${className}`}
        style={sharedStyle}
      >
        {sheen}
        {content}
      </div>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label ?? (card ? `${rankLabel(card.rank)} of ${card.suit}, tap to change` : "Pick a card")}
      whileTap={reduceMotion ? undefined : { scale: 0.92 }}
      whileHover={reduceMotion || disabled ? undefined : { scale: 1.04 }}
      className={`relative shrink-0 rounded-[8px] overflow-hidden flex items-center justify-center select-none cursor-pointer disabled:cursor-default ${shadowClass} ${className}`}
      style={sharedStyle}
    >
      {sheen}
      {content}
    </motion.button>
  );
}
