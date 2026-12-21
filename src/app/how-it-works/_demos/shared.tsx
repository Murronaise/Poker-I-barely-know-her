"use client";

// UX2-4: shared parts for the little looping demos on the "How it works" page.
// Each demo is a short storyboard: a list of step durations, one caption per
// step, and an SVG that draws whatever that step looks like. Everything is
// drawn in code (no video or screenshots), so nothing goes stale when a real
// screen changes. The names and amounts are made up.
//
// A demo only plays while it's on screen. For people who've asked their device
// for reduced motion it never plays: it shows the finished picture, still.

import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { motion, useInView } from "framer-motion";
import { Pause, Play } from "lucide-react";
import {
  ChipContactShadow,
  ChipGradientDefs,
  ChipShade,
  SideChip,
  chipGradientIds,
  type ChipPalette,
} from "@/components/ChipStackShape";

export const VIEW_W = 300;
export const VIEW_H = 170;

export const NEON = "#39FF14";
export const YELLOW = "#facc15";
export const RED = "#ef4444";
export const WHITE = "#FAFAFA";

export const CHIPS: Record<"green" | "red" | "gold" | "cyan", ChipPalette> = {
  green: { base: "#22c55e", dark: "#14532d" },
  red: { base: "#ef4444", dark: "#7f1d1d" },
  gold: { base: "#fbbf24", dark: "#78350f" },
  cyan: { base: "#22d3ee", dark: "#155e75" },
};

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Like Framer's useReducedMotion, but safe for the server-rendered first paint. */
function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_QUERY).matches,
    () => false,
  );
}

export function DemoFrame({
  label,
  durations,
  captions,
  children,
}: {
  /** What the demo shows, for screen readers. */
  label: string;
  /**
   * How long each step stays up, in ms. The last step is the fade-out before
   * the loop restarts; the one before it is the finished picture.
   */
  durations: number[];
  /** One caption per step, not counting the fade-out. */
  captions: string[];
  children: (step: number, still: boolean) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.35 });
  const still = usePrefersReducedMotion();
  const [{ step, cycle }, setPosition] = useState({ step: 0, cycle: 0 });
  const [paused, setPaused] = useState(false);
  const playing = inView && !still && !paused;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      setPosition((p) =>
        p.step + 1 < durations.length
          ? { step: p.step + 1, cycle: p.cycle }
          : { step: 0, cycle: p.cycle + 1 },
      );
    }, durations[step]);
    return () => clearTimeout(timer);
  }, [playing, step, cycle, durations]);

  const finished = durations.length - 2;
  const shown = still ? finished : Math.min(step, finished);
  const fading = !still && step > finished;

  return (
    <div className="relative mb-4">
      <div
        ref={ref}
        role="img"
        aria-label={label}
        data-demo-step={step}
        className="relative overflow-hidden rounded-xl border border-white/10 bg-black/30 bg-[radial-gradient(circle_at_50%_0%,_rgba(57,255,20,0.10)_0%,_transparent_65%)] px-2 pt-8 pb-2 shadow-[inset_0_0_24px_rgba(0,0,0,0.45)]"
      >
        <div aria-hidden="true">
          {/* Faint blueprint grid, so each demo reads as a printed figure plate. */}
          <span className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_85%)]" />
          {/* Crop marks in the bottom corners (the top ones sit behind the label and button). */}
          <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-2.5 w-2.5 border-b border-l border-[#39FF14]/40" />
          <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-2.5 w-2.5 border-b border-r border-[#39FF14]/40" />
          <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-md border border-[#22d3ee]/25 bg-[#22d3ee]/10 px-1.5 py-0.5 text-[10px] font-black tracking-widest uppercase text-[#22d3ee]/80">
            <span className="h-1.5 w-1.5 rounded-full bg-[#39FF14] shadow-[0_0_6px_#39FF14]" />
            Example
          </span>
          {/* A new key each loop means every loop starts from a clean slate,
              instead of everything visibly running backwards. */}
          <motion.svg
            key={still ? "still" : cycle}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="relative mx-auto block w-full max-w-[440px] select-none"
            initial={!still && cycle > 0 ? { opacity: 0 } : false}
            animate={{ opacity: fading ? 0 : 1 }}
            transition={{ duration: 0.4 }}
          >
            {children(shown, still)}
          </motion.svg>
          {/* Fixed height for the tallest (two-line) caption so the card
              doesn't grow/shrink — and the whole page jump — as the
              caption changes from step to step. */}
          <motion.p
            key={captions[shown]}
            initial={still ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative mx-3 mt-1.5 flex min-h-8 items-center justify-center border-t border-white/10 pt-1.5 text-center text-xs font-bold text-white/70 md:min-h-11 md:text-sm"
          >
            {captions[shown]}
          </motion.p>
        </div>
      </div>
      {!still && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Resume animation" : "Pause animation"}
          className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-black/40 text-white/60 backdrop-blur transition-colors hover:border-[#39FF14]/40 hover:text-[#39FF14]"
        >
          {paused ? <Play size={11} fill="currentColor" /> : <Pause size={11} fill="currentColor" />}
        </button>
      )}
    </div>
  );
}

/** SVG text with the house defaults: centred and heavy. */
export function Label({
  x,
  y,
  size = 10,
  fill = WHITE,
  anchor = "middle",
  children,
}: {
  x: number;
  y: number;
  size?: number;
  fill?: string;
  anchor?: "start" | "middle" | "end";
  children: ReactNode;
}) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={800} fill={fill} textAnchor={anchor}>
      {children}
    </text>
  );
}

/** A value that bumps when it changes (counters, totals). */
export function Pop({ value, still, children }: { value: string; still: boolean; children: ReactNode }) {
  return (
    <motion.g
      key={value}
      initial={still ? false : { scale: 1.35 }}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 18 }}
    >
      {children}
    </motion.g>
  );
}

/** A player's circle. No colour yet means they haven't answered. */
export function Avatar({
  cx,
  cy,
  r = 15,
  initial,
  colour,
}: {
  cx: number;
  cy: number;
  r?: number;
  initial: string;
  colour?: string;
}) {
  return (
    <>
      <motion.circle
        cx={cx}
        cy={cy}
        r={r}
        fill={colour ?? "#ffffff"}
        stroke={colour ?? "#ffffff"}
        strokeWidth={2}
        initial={false}
        animate={{ fillOpacity: colour ? 0.22 : 0.02, strokeOpacity: colour ? 1 : 0.3 }}
      />
      <Label x={cx} y={cy + r * 0.28} size={r * 0.8} fill={colour ? WHITE : "rgba(250,250,250,0.45)"}>
        {initial}
      </Label>
    </>
  );
}

/** A fingertip tap: a dot with a ring spreading out from it. Plays once. */
export function Tap({ cx, cy, still }: { cx: number; cy: number; still: boolean }) {
  if (still) return null;
  return (
    <>
      <motion.circle
        cx={cx}
        cy={cy}
        fill="none"
        stroke={WHITE}
        strokeWidth={2}
        initial={{ r: 4, opacity: 0.9 }}
        animate={{ r: 24, opacity: 0 }}
        transition={{ duration: 0.65, ease: "easeOut" }}
      />
      <motion.circle
        cx={cx}
        cy={cy}
        r={7}
        fill={WHITE}
        initial={{ opacity: 0.7 }}
        animate={{ opacity: 0 }}
        transition={{ duration: 0.5 }}
      />
    </>
  );
}

const SUITS: Record<"s" | "h" | "d" | "c", { symbol: string; red: boolean }> = {
  s: { symbol: "♠", red: false },
  h: { symbol: "♥", red: true },
  d: { symbol: "♦", red: true },
  c: { symbol: "♣", red: false },
};

const CARD_GLOW: Record<"neon" | "red", { fill: string; stroke: string; shadow: string }> = {
  neon: { fill: "rgba(57,255,20,0.16)", stroke: NEON, shadow: "0 0 6px rgba(57,255,20,0.5)" },
  red: { fill: "rgba(239,68,68,0.16)", stroke: RED, shadow: "0 0 6px rgba(239,68,68,0.5)" },
};

/**
 * A small playing card (rank + suit), for the Omaha rules demos. `glow`
 * marks it as picked for a hand (green) or picked illegally (red); `dim`
 * marks it as not picked. Drops in from above like a real deal.
 */
export function PlayingCard({
  x,
  y,
  w = 22,
  h = 30,
  rank,
  suit,
  glow,
  dim = false,
  still,
  delay = 0,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  rank: string;
  suit: "s" | "h" | "d" | "c";
  glow?: "neon" | "red";
  dim?: boolean;
  still: boolean;
  delay?: number;
}) {
  const { symbol, red } = SUITS[suit];
  const ink = red ? "#ef4444" : "#0E1117";
  const g = glow ? CARD_GLOW[glow] : null;
  return (
    <motion.g
      initial={still ? false : { y: -16, opacity: 0 }}
      animate={{ y: 0, opacity: dim ? 0.3 : 1 }}
      transition={{ delay: still ? 0 : delay, type: "spring", stiffness: 340, damping: 22 }}
    >
      <motion.rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={4}
        initial={false}
        animate={{ fill: g ? g.fill : "#FAFAFA", stroke: g ? g.stroke : "rgba(14,17,23,0.25)" }}
        strokeWidth={g ? 2 : 1}
        style={g ? { filter: `drop-shadow(${g.shadow})` } : undefined}
      />
      <text x={x + 4} y={y + 12} fontSize={10} fontWeight={800} fill={ink}>
        {rank}
      </text>
      <text x={x + w / 2} y={y + h - 7} fontSize={13} textAnchor="middle" fill={ink}>
        {symbol}
      </text>
    </motion.g>
  );
}

/**
 * A stack of the app's own poker chips (same drawing as the charts). New chips
 * drop in from above; a scattered stack topples sideways and fades.
 */
export function ChipColumn({
  cx,
  baseY,
  count,
  rx,
  thickness,
  palette,
  still,
  scattered = false,
}: {
  cx: number;
  /** Where the bottom of the stack sits. */
  baseY: number;
  count: number;
  rx: number;
  thickness: number;
  palette: ChipPalette;
  still: boolean;
  scattered?: boolean;
}) {
  const ids = chipGradientIds(useId());
  return (
    <>
      <ChipGradientDefs ids={ids} palette={palette} />
      {count > 0 && !scattered && <ChipContactShadow cx={cx} y={baseY} width={rx * 2} ids={ids} />}
      {Array.from({ length: count }, (_, i) => (
        <motion.g
          key={i}
          initial={still ? false : { y: -34, opacity: 0 }}
          animate={
            scattered
              ? { x: (i % 2 === 0 ? -1 : 1) * (5 + i * 3), y: i * thickness, opacity: 0.22 }
              : { x: 0, y: 0, opacity: 1 }
          }
          transition={{
            delay: scattered ? 0 : (i % 4) * 0.08,
            type: "spring",
            stiffness: 300,
            damping: 20,
          }}
        >
          <SideChip
            x={cx - rx}
            y={baseY - thickness * (i + 1)}
            width={rx * 2}
            height={thickness}
            index={i}
            topExposed={i === count - 1}
            ids={ids}
          />
          {/* Shaded chip by chip so the shading travels with a moving chip. */}
          <ChipShade
            x={cx - rx}
            y={baseY - thickness * (i + 1)}
            width={rx * 2}
            height={thickness}
            ids={ids}
          />
        </motion.g>
      ))}
    </>
  );
}
