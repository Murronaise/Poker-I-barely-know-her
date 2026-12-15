"use client";

// Chip-stack SVG shape: a drop-in custom shape for a Recharts <Bar> that
// draws each bar as a stack of 3D-looking poker chips instead of a flat
// rectangle. Shared by the lifetime-profit chart (Home, Leaderboards) and the
// Stats page's pot-size chart so the two can't drift apart.
//
// Usage: <Bar dataKey="..." shape={<ChipStackShape valueKey="..." />}
//        isAnimationActive={false} />  and give the <BarChart>
// `style={{ overflow: "visible" }}`. Both are needed: the chips drop in from
// above the plot (CSS `chip-drop` keyframes in globals.css) so the chart must
// not clip them, and Recharts' own bar animation would fight the drop.

export type ChipPalette = {
  /** Top face of each chip. */
  base: string;
  /** Chip sides. */
  dark: string;
};

type ChipStackProps = {
  // Injected by Recharts.
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: Record<string, unknown>;
  /** Field on the row holding the bar's value (its sign picks the default colour). */
  valueKey?: string;
  /** Field on the row that's unique per bar (used for React keys). */
  idKey?: string;
  /** Override the colours for a row. Defaults to green for >= 0, red below. */
  palette?: (payload: Record<string, unknown>) => ChipPalette;
  /** Height of one chip in px. Raise it to draw fewer chips on crowded charts. */
  chipThickness?: number;
};

/**
 * One isometric chip (side wall, white edge stripes, top face with dashed
 * ring). The single source of the chip look: the chart bars above and the
 * blind-level timer (ChipStackTimer) both draw chips with it. Render inside
 * an <svg>. `y` is the centre of the chip's top face.
 */
export function ChipDisc(props: {
  cx: number;
  y: number;
  rx: number;
  ry: number;
  thickness: number;
  base: string;
  dark: string;
}) {
  const { cx, y, rx, ry, thickness, base, dark } = props;
  return (
    <>
      <ellipse cx={cx} cy={y + thickness} rx={rx} ry={ry} fill={dark} />
      <rect x={cx - rx} y={y} width={rx * 2} height={thickness} fill={dark} />
      <rect x={cx - rx} y={y} width={3} height={thickness} fill="#ffffff" opacity={0.8} />
      <rect x={cx + rx - 3} y={y} width={3} height={thickness} fill="#ffffff" opacity={0.8} />
      <rect x={cx - 3} y={y} width={6} height={thickness} fill="#ffffff" opacity={0.8} />
      <ellipse cx={cx} cy={y} rx={rx} ry={ry} fill={base} />
      <ellipse cx={cx} cy={y} rx={rx * 0.75} ry={ry * 0.75} fill="transparent" stroke="#ffffff" strokeWidth={1.5} strokeDasharray="3 3" opacity={0.9} />
      <ellipse cx={cx} cy={y} rx={rx * 0.4} ry={ry * 0.4} fill={dark} opacity={0.3} />
    </>
  );
}

const GREEN: ChipPalette = { base: "#22c55e", dark: "#14532d" };
const RED: ChipPalette = { base: "#ef4444", dark: "#7f1d1d" };

export function ChipStackShape(props: ChipStackProps) {
  const {
    x = 0,
    y = 0,
    width = 0,
    height = 0,
    payload,
    valueKey = "profit",
    idKey = "name",
    palette,
    chipThickness = 10,
  } = props;
  if (!payload || height === 0 || isNaN(height)) return null;

  // Recharts reports a negative bar either as (y = zero line, height > 0) or
  // (y = bar end, height < 0) depending on version; normalise to the top edge.
  const top = Math.min(y, y + height);
  const barHeight = Math.abs(height);

  const isPositive = Number(payload[valueKey] ?? 0) >= 0;
  const numChips = Math.max(1, Math.ceil(barHeight / chipThickness));

  const cx = x + width / 2;
  // Bars wider than 50px keep the original 6px inset. Narrow phone-width
  // bars use a proportional inset so the chips stay chunky instead of
  // shrinking to slivers.
  const rx = width / 2 - Math.min(6, width * 0.12);
  const ry = rx * 0.35;
  // Positive stacks grow up from the zero line (bar bottom); negative stacks
  // hang down from it (bar top).
  const baseLine = top + barHeight;
  const zeroLine = top;
  const { base: baseColor, dark: darkColor } = palette
    ? palette(payload)
    : isPositive
      ? GREEN
      : RED;
  const id = String(payload[idKey] ?? "");

  // CSS-driven drop-in (see `chip-drop` keyframes in globals.css). One
  // animation per chip, GPU-composited, suppressed by prefers-reduced-motion.
  const chips = [];
  for (let i = 0; i < numChips; i++) {
    const chipY = isPositive
      ? baseLine - chipThickness * (i + 1)
      : zeroLine + chipThickness * i;
    const delay = `${i * 60}ms`;
    chips.push(
      <g
        key={`${id}-${i}`}
        className="chip-drop"
        style={{ animationDelay: delay }}
      >
        <ChipDisc cx={cx} y={chipY} rx={rx} ry={ry} thickness={chipThickness} base={baseColor} dark={darkColor} />
      </g>
    );
  }

  // Negative stacks hang down: paint the deepest chip first so the chips
  // nearer the zero line overlap it, keeping the 3D perspective correct.
  return <g>{isPositive ? chips : chips.reverse()}</g>;
}
