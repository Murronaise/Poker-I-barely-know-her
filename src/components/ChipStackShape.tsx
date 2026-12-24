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
// Every colour is one small picture holding eight chips side by side, each
// turned differently, so a stack is one download however tall it is.
// docs/handoff/chips says how they were made. A stack hanging below zero is the
// same picture upside down: we see the underside of its lowest chip.
//
// ChipPile (a stack in any <svg>) and LoneChip (one on its own) draw the same
// chips for the blind clock, the night tickets and the celebrations.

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

/** How many chips, and how thick, fill `height` exactly. Never thinner than a chip can look. */
export function fitPile(height: number, thickness: number): { count: number; thickness: number } {
  const ovals = (2 * OVAL) / EDGE;
  const count = Math.max(1, Math.round(height / thickness - ovals));
  return { count, thickness: Math.max(thickness * 0.6, height / (count + ovals)) };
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

const LONE_COLOURS = ["green", "red", "cyan", "neon", "gold", "blue", "purple", "grey"] as const;
export type LoneChipColour = (typeof LONE_COLOURS)[number];

/** A single chip centred on (`cx`, `cy`), for chips that fly about on their own. */
export function LoneChip({ cx, cy, width, colour }: { cx: number; cy: number; width: number; colour: LoneChipColour }) {
  const height = (width * CHIP_H) / CHIP_W;
  return (
    <ChipCell
      sheet={picture("chips-mix").src}
      cell={LONE_COLOURS.indexOf(colour)}
      x={cx - width / 2}
      y={cy - height / 2}
      width={width}
      height={height}
    />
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
  /** Override the colour for a row. Defaults to green for >= 0, red below. */
  colour?: (payload: Record<string, unknown>) => ChipColour;
  /** Height of one chip in px (wide bars add 2). Raise it to draw fewer chips
   *  on crowded charts. */
  chipThickness?: number;
};

const WIDE_BAR = 70;

export function ChipStackShape(props: ChipStackProps) {
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    payload,
    valueKey = "profit",
    idKey = "name",
    colour,
    chipThickness = 7,
  } = props;
  if (!payload || height === 0 || isNaN(height)) return null;

  // Recharts reports a negative bar either as (y = zero line, height > 0) or
  // (y = bar end, height < 0) depending on version; normalise to the top edge.
  const top = Math.min(y, y + height);
  const barHeight = Math.abs(height);
  const isPositive = Number(payload[valueKey] ?? 0) >= 0;

  // Wide desktop bars need taller chips or they look like thin slats. Either
  // way the pile ends exactly where the bar would.
  const { count, thickness } = fitPile(barHeight, width >= WIDE_BAR ? chipThickness + 2 : chipThickness);
  // Narrow phone-width bars use a proportional gap so the chips stay chunky.
  const gap = Math.min(6, width * 0.12);
  return (
    <ChipPile
      x={x + gap}
      y={isPositive ? top + barHeight : top}
      width={width - gap * 2}
      thickness={thickness}
      count={count}
      colour={colour ? colour(payload) : isPositive ? "green" : "red"}
      hanging={!isPositive}
      start={String(payload[idKey] ?? "").length}
      chipClass={isPositive ? "chip-drop" : "chip-drop chip-drop-under"}
      chipStyle={(i) => ({ animationDelay: `${i * 60}ms` })}
    />
  );
}
