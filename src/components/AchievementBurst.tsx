"use client";

// A short celebration when an achievement unlocks: poker chips and confetti
// fly up and out from the middle of the screen, then fall away. It sits on top
// of the page but ignores taps and clears itself after a few seconds, so it
// never blocks the unlock card underneath. Skipped for people who've asked
// their device for reduced motion.

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

const CHIP_COLOURS = ["#39FF14", "#facc15", "#ef4444", "#38bdf8", "#c084fc", "#f8fafc"];
const CONFETTI_COLOURS = ["#39FF14", "#facc15", "#fb923c", "#22d3ee", "#c084fc", "#f472b6"];
const CHIP_COUNT = 14;
const CONFETTI_COUNT = 36;
export const BURST_MS = 3200;

type Piece = {
  id: number;
  kind: "chip" | "confetti";
  colour: string;
  x: number; // sideways travel, px
  up: number; // how high it flies, px
  fall: number; // where it ends up below the start, px
  spin: number; // degrees
  delay: number;
  duration: number;
  size: number;
};

function makePieces(amount: number): Piece[] {
  const rand = (min: number, max: number) => min + Math.random() * (max - min);
  const pieces: Piece[] = [];
  const chips = Math.round(CHIP_COUNT * amount);
  const total = chips + Math.round(CONFETTI_COUNT * amount);
  for (let i = 0; i < total; i++) {
    const chip = i < chips;
    pieces.push({
      id: i,
      kind: chip ? "chip" : "confetti",
      colour: (chip ? CHIP_COLOURS : CONFETTI_COLOURS)[i % (chip ? CHIP_COLOURS : CONFETTI_COLOURS).length],
      x: rand(-170, 170) * (chip ? 1 : 1.3),
      up: rand(chip ? 140 : 90, chip ? 260 : 320),
      fall: rand(160, 340),
      spin: rand(-540, 540),
      delay: rand(0, 0.25),
      duration: rand(1.9, 2.8),
      size: chip ? rand(22, 30) : rand(6, 11),
    });
  }
  return pieces;
}

export default function AchievementBurst({
  onDone,
  amount = 1,
  originTop = "45%",
}: {
  onDone?: () => void;
  /** Share of the full burst's chips and confetti, for lighter moments. */
  amount?: number;
  /** Where it bursts from, measured from the top of the screen. */
  originTop?: number | string;
}) {
  const reduceMotion = !!useReducedMotion();
  const [show, setShow] = useState(true);
  const [pieces] = useState(() => makePieces(amount));
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    const t = setTimeout(() => {
      setShow(false);
      doneRef.current?.();
    }, reduceMotion ? 0 : BURST_MS);
    return () => clearTimeout(t);
  }, [reduceMotion]);

  if (!show || reduceMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] overflow-hidden"
      data-testid="achievement-burst"
    >
      <div className="absolute left-1/2" style={{ top: originTop }}>
        {pieces.map((p) => (
          <motion.span
            key={p.id}
            className="absolute block"
            style={{
              width: p.size,
              height: p.kind === "chip" ? p.size : p.size * 0.55,
              marginLeft: -p.size / 2,
              marginTop: -p.size / 2,
              background: p.colour,
              borderRadius: p.kind === "chip" ? "9999px" : 2,
              // Chips get a dashed white rim like the edge of a real chip.
              border: p.kind === "chip" ? "3px dashed rgba(255,255,255,0.85)" : undefined,
              boxShadow: p.kind === "chip" ? "0 2px 6px rgba(0,0,0,0.5), inset 0 0 0 2px rgba(0,0,0,0.25)" : undefined,
            }}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1, scale: 0.4 }}
            animate={{
              x: [0, p.x * 0.7, p.x],
              y: [0, -p.up, p.fall],
              rotate: p.spin,
              opacity: [1, 1, 0],
              scale: [0.4, 1, 1],
            }}
            transition={{
              duration: p.duration,
              delay: p.delay,
              times: [0, 0.4, 1],
              ease: ["easeOut", "easeIn"],
            }}
          />
        ))}
      </div>
    </div>
  );
}
