"use client";

// The "settled" moment (AN1), played the instant someone is ticked as paid:
// the row glows, a tick draws itself in, and a single chip flips up out of
// the badge with a few green sparks. Everything is over inside PAID_MOMENT_MS
// and ignores taps, so the next person can be ticked straight away. Skipped
// for people who've asked their device for reduced motion.
//
// Callers mount these only for a tick made just now, never because a game
// that was already paid has rendered.

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChipGradientDefs, LoneChip, chipGradientIds } from "@/components/ChipStackShape";

export const PAID_MOMENT_MS = 600;

const SPARKS = [
  { x: -34, y: -8, size: 4 },
  { x: -24, y: -24, size: 5 },
  { x: -8, y: 20, size: 3 },
  { x: 18, y: -26, size: 4 },
  { x: 34, y: -10, size: 5 },
  { x: 24, y: 17, size: 3 },
  { x: -28, y: 14, size: 3 },
];

/** `playing` is true for PAID_MOMENT_MS after `play()`. */
export function usePaidMoment() {
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    clearTimeout(timer.current);
    setPlaying(true);
    timer.current = setTimeout(() => setPlaying(false), PAID_MOMENT_MS);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return { playing, play, stop };
}

/** A green pulse around the whole row, which must be `relative` and `rounded-xl`. */
export function PaidRowGlow() {
  if (useReducedMotion()) return null;
  return (
    <motion.span
      aria-hidden="true"
      data-testid="paid-row-glow"
      className="pointer-events-none absolute -inset-px rounded-xl border border-[#39FF14]/70 bg-[#39FF14]/[0.07] shadow-[0_0_22px_rgba(57,255,20,0.45),inset_0_0_18px_rgba(57,255,20,0.18)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 0] }}
      transition={{ duration: 0.55, times: [0, 0.25, 1], ease: "easeOut" }}
    />
  );
}

/** The flipping chip and sparks. Put it inside a `relative` wrapper around the badge. */
export function PaidBurst() {
  const ids = chipGradientIds(useId());
  if (useReducedMotion()) return null;
  return (
    <span
      aria-hidden="true"
      data-testid="paid-burst"
      className="pointer-events-none absolute left-1/2 top-1/2 z-10"
    >
      {SPARKS.map((s, i) => (
        <motion.span
          key={i}
          className="absolute block rounded-full bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.9)]"
          style={{ width: s.size, height: s.size, marginLeft: -s.size / 2, marginTop: -s.size / 2 }}
          initial={{ x: 0, y: 0, opacity: 0, scale: 1 }}
          animate={{ x: s.x, y: s.y, opacity: [0, 1, 0], scale: [1, 1, 0.3] }}
          transition={{ duration: 0.42, delay: 0.08, ease: "easeOut" }}
        />
      ))}
      {/* The coin flip: squashing through zero height turns the chip over. */}
      <motion.span
        className="absolute block"
        style={{ width: 32, height: 24, marginLeft: -16, marginTop: -12 }}
        initial={{ y: 0, scaleY: 1, scale: 0.5, opacity: 0 }}
        animate={{
          y: [0, -34, -26],
          scaleY: [1, -1, 1],
          scale: [0.5, 1.15, 0.9],
          opacity: [1, 1, 0],
        }}
        transition={{ duration: 0.55, times: [0, 0.55, 1], ease: "easeOut" }}
      >
        <svg width="32" height="24" viewBox="0 0 32 24" className="overflow-visible">
          <ChipGradientDefs ids={ids} palette={{ base: "#22c55e", dark: "#14532d" }} />
          <LoneChip cx={16} cy={12} width={30} height={9} ids={ids} />
        </svg>
      </motion.span>
    </span>
  );
}

/** A tick that draws itself. Same shape as lucide's Check, so swapping back is seamless. */
export function DrawnCheck({ size }: { size: number }) {
  const reduceMotion = !!useReducedMotion();
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <motion.path
        d="M4 12l5 5L20 6"
        initial={reduceMotion ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.3, delay: 0.05, ease: "easeOut" }}
      />
    </svg>
  );
}
