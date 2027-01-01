"use client";

// A small face-up playing card (or an empty space for one), used by the Hand
// Helper, "Who wins?", choosing a card, and the Hand of the Night on a game's
// results. The big cards on the Hand Helper's table are in vault/CardFace.
//
// DIMS below must stay in sync with SuitPicker's Flyout, which
// hardcodes the "lg" size (56 x 78) to position its magnified preview.

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { inkOf, SuitMark } from "@/components/vault/CardFace";
import { cardKey, rankLabel, type Card } from "@/lib/poker-hand";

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

  const faded = disabled || dimmed;

  const ink = { color: card ? inkOf(card.suit) : undefined };
  const face = card && (
    <>
      <span style={{ fontSize: w * 0.5, fontWeight: 700, letterSpacing: "-0.04em" }}>{rankLabel(card.rank)}</span>
      <SuitMark suit={card.suit} size={w * 0.42} className="mt-[3px]" />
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
          className={`font-light ${interactive ? "text-[#7DFF62]/70 drop-shadow-[0_0_6px_rgba(57,255,20,0.5)]" : "text-white/15"}`}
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
      ? "linear-gradient(170deg, #f7f1e4, #e2dac8)"
      : interactive
        ? "radial-gradient(ellipse at 50% 30%, rgba(57,255,20,0.08), rgba(0,0,0,0.45) 75%)"
        : "rgba(0,0,0,0.35)",
    // Empty spaces are sunk into the table; the one you
    // can fill next gets a green seam.
    border: card
      ? "none"
      : interactive
        ? "1.5px solid rgba(125,255,98,0.6)"
        : "1.5px solid rgba(185,138,69,0.4)",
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
        className={`relative shrink-0 rounded-[6px] overflow-hidden flex items-center justify-center select-none ${shadowClass} ${className}`}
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
      whileHover={reduceMotion || disabled ? undefined : { scale: 1.04 }}
      className={`relative shrink-0 rounded-[6px] overflow-hidden flex items-center justify-center select-none cursor-pointer disabled:cursor-default ${shadowClass} ${className}`}
      style={sharedStyle}
    >
      {content}
    </motion.button>
  );
}
