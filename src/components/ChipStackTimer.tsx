// A small stack of poker chips that melts away from the top as a blind level
// runs out. Same side-on chips as the charts (the pieces in ChipStackShape.tsx);
// this is just a plain SVG, not a Recharts shape. Purely decorative: the exact
// time is always shown next to it as text, so it's hidden from screen readers.

import { useId } from "react";
import {
  ChipContactShadow,
  ChipGradientDefs,
  ChipShade,
  SideChip,
  chipGradientIds,
  type ChipPalette,
} from "./ChipStackShape";

export type ChipTimerTone = "ok" | "low" | "expired" | "break";

const PALETTES: Record<ChipTimerTone, ChipPalette> = {
  ok: { base: "#22c55e", dark: "#14532d" },
  low: { base: "#facc15", dark: "#713f12" },
  expired: { base: "#ef4444", dark: "#7f1d1d" },
  break: { base: "#fbbf24", dark: "#78350f" },
};

const CHIPS = 10;
const THICKNESS = 7;
const RX = 20;
const RY = 7;
const WIDTH = RX * 2 + 4;
const HEIGHT = CHIPS * THICKNESS + RY * 2;

/** How many of the CHIPS are still standing: any time left keeps at least one. */
export function chipsRemaining(fillPct: number): number {
  if (!(fillPct > 0)) return 0;
  return Math.max(1, Math.min(CHIPS, Math.ceil((fillPct / 100) * CHIPS)));
}

export function ChipStackTimer({ fillPct, tone }: { fillPct: number; tone: ChipTimerTone }) {
  const left = chipsRemaining(fillPct);
  const palette = PALETTES[tone];
  const ids = chipGradientIds(useId());
  const cx = WIDTH / 2;
  const baseLine = HEIGHT - RY;
  const slots = [];
  for (let i = 0; i < CHIPS; i++) {
    const y = baseLine - THICKNESS * (i + 1);
    // Chips already gone leave a faint ring so you can see how tall it started.
    slots.push(
      i < left ? (
        <g key={i}>
          <SideChip
            x={cx - RX}
            y={y}
            width={RX * 2}
            height={THICKNESS}
            index={i}
            topExposed={i === left - 1}
            ids={ids}
          />
        </g>
      ) : (
        <rect
          key={i}
          x={cx - RX}
          y={y}
          width={RX * 2}
          height={THICKNESS}
          rx={2}
          fill="none"
          stroke="#ffffff"
          strokeWidth={1}
          strokeDasharray="3 3"
          opacity={0.12}
        />
      ),
    );
  }
  return (
    <svg
      aria-hidden
      focusable="false"
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="shrink-0"
      data-chips-left={left}
    >
      <ChipGradientDefs ids={ids} palette={palette} />
      {slots}
      {left > 0 && (
        <>
          <ChipShade
            x={cx - RX}
            y={baseLine - THICKNESS * left}
            width={RX * 2}
            height={THICKNESS * left}
            ids={ids}
          />
          <ChipContactShadow cx={cx} y={baseLine} width={RX * 2} ids={ids} />
        </>
      )}
    </svg>
  );
}
