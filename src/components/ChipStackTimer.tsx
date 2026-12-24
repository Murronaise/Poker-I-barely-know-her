// A small stack of poker chips that melts away from the top as a blind level
// runs out. The same chips as the charts (ChipPile in ChipStackShape.tsx);
// this is just a plain SVG, not a Recharts shape. Purely decorative: the exact
// time is always shown next to it as text, so it's hidden from screen readers.

import { ChipPile, pileHeight, type ChipColour } from "./ChipStackShape";

export type ChipTimerTone = "ok" | "low" | "expired" | "break";

const COLOURS: Record<ChipTimerTone, ChipColour> = {
  ok: "green",
  low: "gold",
  expired: "red",
  break: "amber",
};

const CHIPS = 10;
const THICKNESS = 7;
const CHIP_WIDTH = 42;
const WIDTH = CHIP_WIDTH + 2;
const HEIGHT = Math.ceil(pileHeight(CHIPS, THICKNESS));

/** How many of the CHIPS are still standing: any time left keeps at least one. */
export function chipsRemaining(fillPct: number): number {
  if (!(fillPct > 0)) return 0;
  return Math.max(1, Math.min(CHIPS, Math.ceil((fillPct / 100) * CHIPS)));
}

export function ChipStackTimer({ fillPct, tone }: { fillPct: number; tone: ChipTimerTone }) {
  const left = chipsRemaining(fillPct);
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
      {/* Chips already gone leave a faint ring so you can see how tall it started. */}
      {Array.from({ length: CHIPS - left }, (_, gone) => (
        <rect
          key={gone}
          x={1}
          y={2 + THICKNESS * gone}
          width={CHIP_WIDTH}
          height={THICKNESS}
          rx={2}
          fill="none"
          stroke="#ffffff"
          strokeWidth={1}
          strokeDasharray="3 3"
          opacity={0.12}
        />
      ))}
      <ChipPile x={1} y={HEIGHT} width={CHIP_WIDTH} thickness={THICKNESS} count={left} colour={COLOURS[tone]} />
    </svg>
  );
}
