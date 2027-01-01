// The app's poker chips: photographed-looking clay chips, piled up one by one.
//
// ChipStackShape is a drop-in custom shape for a Recharts <Bar> that draws each
// bar as a stack of chips instead of a flat rectangle. Shared by the
// lifetime-profit chart (Home, Leaderboards) and the Stats page's pot-size
// chart so the two can't drift apart.
//
// Usage: <Bar dataKey="..." shape={<ChipStackShape valueKey="..." />}
//        isAnimationActive={false} />  and give the <BarChart>
// `style={{ overflow: "visible" }}`. Both are needed: the chips drop in from
// above the plot (CSS `chip-drop` keyframes in globals.css) so the chart must
// not clip them, and Recharts' own bar animation would fight the drop.
//
// The blind clock's colours are each one small picture holding eight chips side
// by side, turned differently, so a stack is one download however tall it is.
// docs/handoff/chips says how they were made. A stack hanging below zero is the
// same picture upside down: we see the underside of its lowest chip.
//
// VaultPile is a stack of Home's chips in any <svg>. ChipPile is the small one
// on the live table's blind clock.

import type { CSSProperties } from "react";
import { picture } from "@/lib/pictures";

/** The colours that come as a whole stack. */
export type ChipColour = "green" | "red" | "cyan" | "neon" | "gold" | "amber" | "grey";

// One chip's place in the picture: 160 by 50, of which 13 is the oval of its
// top, 24 its edge, and 13 the curve underneath.
const CHIP_W = 160;
const CHIP_H = 50;
const OVAL = 13;
const EDGE = 24;
const CHIPS_IN_PICTURE = 8;

/** Shown for the moment before the picture arrives, or if it never does. */
const PLAIN: Record<ChipColour, string> = {
  green: "#1eb254",
  red: "#de3434",
  cyan: "#14a0ba",
  neon: "#34e21e",
  gold: "#ecba14",
  amber: "#f08018",
  grey: "#707e94",
};

/** One of the eight chips in a picture, with its top left corner at (`x`, `y`). */
function ChipCell(props: { sheet: string; cell: number; x: number; y: number; width: number; height: number }) {
  const { sheet, cell, ...box } = props;
  return (
    <svg {...box} viewBox={`${cell * CHIP_W} 0 ${CHIP_W} ${CHIP_H}`} preserveAspectRatio="none">
      <image href={sheet} width={CHIP_W * CHIPS_IN_PICTURE} height={CHIP_H} preserveAspectRatio="none" />
    </svg>
  );
}

/** How tall a pile of `count` chips stands, rounded top and bottom included. */
export function pileHeight(count: number, thickness: number): number {
  return (count + (2 * OVAL) / EDGE) * thickness;
}

/**
 * A pile of chips `width` wide in any <svg>. It stands on `y`, or hangs from
 * it with `hanging`. `chipClass` and `chipStyle` go on each chip, counted from
 * `y` outwards, for animation.
 */
export function ChipPile({
  x,
  y,
  width,
  thickness,
  count,
  colour,
  hanging = false,
  start = 0,
  chipClass,
  chipStyle,
}: {
  x: number;
  y: number;
  width: number;
  thickness: number;
  count: number;
  colour: ChipColour;
  hanging?: boolean;
  /** Any number: piles with different ones don't match chip for chip. */
  start?: number;
  chipClass?: string;
  chipStyle?: (i: number) => CSSProperties;
}) {
  const sheet = picture(`chips-${colour}`).src;
  const height = (thickness * CHIP_H) / EDGE;
  const oval = (thickness * OVAL) / EDGE;
  return (
    // Drawn as if standing on zero going up; a hanging pile is that, flipped.
    <g transform={`translate(${x} ${y})${hanging ? " scale(1 -1)" : ""}`}>
      {Array.from({ length: count }, (_, i) => {
        const top = -(thickness * (i + 1) + 2 * oval);
        return (
          <g key={i} className={chipClass} style={chipStyle?.(i)}>
            {/* Hidden behind the chip once its picture is here. */}
            <rect x={0.5} y={top + oval + 0.5} width={width - 1} height={thickness - 1} fill={PLAIN[colour]} />
            <ChipCell sheet={sheet} cell={(i * 3 + start) % CHIPS_IN_PICTURE} x={0} y={top} width={width} height={height} />
          </g>
        );
      })}
    </g>
  );
}

// The vault's own chips, the same ones as Home's stacks: 260 by 120, with the chip itself from (20, 32) to (240, 92).
const LIFT = 0.0755;
const ONE = 60 / 220;
const KINDS = { win: "win", lose: "lose", plain: "win" } as const;
export type VaultChips = keyof typeof KINDS;

/** How tall a pile of these stands, for its width. */
export const vaultHeight = (count: number, width: number) => width * (ONE + (count - 1) * LIFT);

/** How many of them, and how far each lifts the next, to stand `height` tall. Never less than one chip. */
export function fitVault(height: number, width: number): { count: number; lift: number } {
  const over = Math.max(0, height - width * ONE);
  const count = 1 + Math.round(over / (width * LIFT));
  return { count, lift: count > 1 ? over / (count - 1) : 0 };
}

/** A pile of Home's chips in any <svg>, standing on `y` or hanging from it. `plain` is the same chip without its colour. */
export function VaultPile({
  x, y, width, count, lift = width * LIFT, kind = "win", hanging = false, start = 0, chipClass, chipStyle,
}: {
  x: number;
  y: number;
  width: number;
  count: number;
  lift?: number;
  kind?: VaultChips;
  hanging?: boolean;
  /** Any number: piles with different ones don't match chip for chip. */
  start?: number;
  chipClass?: string;
  chipStyle?: (i: number) => CSSProperties;
}) {
  const s = width / 220;
  return (
    <g transform={`translate(${x} ${y})${hanging ? " scale(1 -1)" : ""}`} style={kind === "plain" ? { filter: "grayscale(1)" } : undefined}>
      {Array.from({ length: count }, (_, i) => (
        <image
          key={i}
          href={`/vault/low-${KINDS[kind]}${(i * 7 + start) % 3}.webp`}
          x={(Math.sin(start * 17 + i * 7.3) * 4.3 - 20) * s}
          y={-92 * s - i * lift}
          width={260 * s}
          height={120 * s}
          className={chipClass}
          style={chipStyle?.(i)}
        />
      ))}
    </g>
  );
}

type ChipStackProps = {
  // Injected by Recharts.
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: Record<string, unknown>;
  /** Field on the row holding the bar's value (its sign picks the default colour). */
  valueKey?: string;
  /** Field on the row that's unique per bar. */
  idKey?: string;
};

export function ChipStackShape(props: ChipStackProps) {
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    payload,
    valueKey = "profit",
    idKey = "name",
  } = props;
  if (!payload || height === 0 || isNaN(height)) return null;

  // Recharts reports a negative bar either as (y = zero line, height > 0) or
  // (y = bar end, height < 0) depending on version; normalise to the top edge.
  const top = Math.min(y, y + height);
  const barHeight = Math.abs(height);
  const isPositive = Number(payload[valueKey] ?? 0) >= 0;

  // Narrow phone-width bars use a proportional gap so the chips stay chunky.
  const gap = Math.min(6, width * 0.12);
  const wide = width - gap * 2;
  // The pile ends exactly where the bar would.
  const pile = fitVault(barHeight, wide);
  return (
    <VaultPile
      x={x + gap}
      y={isPositive ? top + barHeight : top}
      width={wide}
      {...pile}
      kind={isPositive ? "win" : "lose"}
      hanging={!isPositive}
      start={String(payload[idKey] ?? "").length}
      chipClass={isPositive ? "chip-drop" : "chip-drop chip-drop-under"}
      chipStyle={(i) => ({ animationDelay: `${(i / pile.count) * 1200}ms` })}
    />
  );
}
