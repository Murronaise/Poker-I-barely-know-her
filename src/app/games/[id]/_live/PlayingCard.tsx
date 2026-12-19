"use client";

// HH1: a face-up playing card (or an empty/placeholder slot), used by the
// hand helper's hole-card and board rows and by its card picker. Visually a
// companion to DealAnimation's card BACK: same rounded corners and neon
// green frame, but face up with a real rank + suit so it reads instantly at
// a glance during a live hand.

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cardKey, rankLabel, suitSymbol, type Card } from "@/lib/poker-hand";

const RED_SUITS = new Set(["h", "d"]);

export type CardSize = "sm" | "md" | "lg";

const DIMS: Record<CardSize, { w: number; h: number }> = {
  sm: { w: 34, h: 47 },
  md: { w: 44, h: 61 },
  lg: { w: 56, h: 78 },
};

export default function PlayingCard({
  card,
  size = "md",
  onClick,
  disabled,
  dimmed,
  label,
  className = "",
}: {
  card: Card | null;
  size?: CardSize;
  onClick?: () => void;
  disabled?: boolean;
  /** Greys the card out without removing it (e.g. a board slot not reached yet). */
  dimmed?: boolean;
  label?: string;
  className?: string;
}) {
  const reduceMotion = !!useReducedMotion();
  const { w, h } = DIMS[size];
  const interactive = !!onClick && !disabled;
  const red = card ? RED_SUITS.has(card.suit) : false;

  const content = (
    <AnimatePresence mode="wait" initial={false}>
      {card ? (
        <motion.span
          key={cardKey(card)}
          className="flex flex-col items-center justify-center leading-none"
          initial={reduceMotion ? false : { scale: 0.4, rotate: -12, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          exit={reduceMotion ? { opacity: 0 } : { scale: 0.5, opacity: 0 }}
          transition={{ type: "spring", damping: 16, stiffness: 340 }}
          style={{ color: red ? "#c81e3e" : "#14171c" }}
        >
          <span style={{ fontSize: w * 0.36, fontWeight: 900 }}>{rankLabel(card.rank)}</span>
          <span style={{ fontSize: w * 0.3, marginTop: -2 }}>{suitSymbol(card.suit)}</span>
        </motion.span>
      ) : (
        <motion.span
          key="empty"
          className="text-white/20"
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
      ? "linear-gradient(160deg, #fbfbf7 0%, #e7e7e0 100%)"
      : "linear-gradient(145deg, rgba(255,255,255,0.05), rgba(255,255,255,0.015))",
    border: card ? "1.5px solid rgba(0,0,0,0.15)" : "1.5px dashed rgba(255,255,255,0.18)",
    boxShadow: card
      ? disabled || dimmed
        ? "0 2px 6px rgba(0,0,0,0.35)"
        : "0 3px 10px rgba(0,0,0,0.45), 0 0 10px rgba(57,255,20,0.12)"
      : "none",
    opacity: dimmed ? 0.35 : 1,
  } as const;

  if (!interactive) {
    return (
      <div
        aria-label={label ?? (card ? `${rankLabel(card.rank)} of ${card.suit}` : "Empty card slot")}
        className={`relative shrink-0 rounded-[8px] flex items-center justify-center select-none ${className}`}
        style={sharedStyle}
      >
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
      className={`relative shrink-0 rounded-[8px] flex items-center justify-center select-none cursor-pointer disabled:cursor-default ${className}`}
      style={sharedStyle}
    >
      {content}
    </motion.button>
  );
}
