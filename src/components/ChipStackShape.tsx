"use client";

// Chip-stack SVG shape: a drop-in custom shape for a Recharts <Bar> that
// draws each bar as a stack of poker chips instead of a flat rectangle.
// Shared by the lifetime-profit chart (Home, Leaderboards) and the Stats
// page's pot-size chart so the two can't drift apart.
//
// Usage: <Bar dataKey="..." shape={<ChipStackShape valueKey="..." />}
//        isAnimationActive={false} />  and give the <BarChart>
// `style={{ overflow: "visible" }}`. Both are needed: the chips drop in from
// above the plot (CSS `chip-drop` keyframes in globals.css) so the chart must
// not clip them, and Recharts' own bar animation would fight the drop.
//
// The chips here are drawn side-on (a dead-on elevation of the stack, no top
// face/ellipse) rather than the bird's-eye view ChipDisc below uses: a top
// perspective reads fine for a stack growing up but wrong for one hanging
// below a zero line (UI-1). ChipDisc keeps its own look because
// ChipStackTimer and the how-it-works demos draw single small chips, not
// tall stacks, so they don't hit that problem.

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
 * ring). Used by the blind-level timer (ChipStackTimer) and the how-it-works
 * demos, which draw a single small chip or two rather than a tall stack.
 * Render inside an <svg>. `y` is the centre of the chip's top face.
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

// Bell-curve segment widths for one chip's edge pattern: narrow near the
// stack's left/right silhouette, wide in the middle, so the checker reads as
// a curved cylinder edge rather than an evenly printed grid. Three tiers so
// narrow phone-width bars don't get slivers.
const SEGMENTS_WIDE = [0.5, 0.72, 0.95, 1.18, 1.35, 1.35, 1.18, 0.95, 0.72, 0.5];
const SEGMENTS_MED = [0.6, 0.95, 1.3, 1.3, 0.95, 0.6];
const SEGMENTS_NARROW = [0.7, 1.2, 1.2, 0.7];

function segmentWeightsFor(width: number): number[] {
  if (width >= 70) return SEGMENTS_WIDE;
  if (width >= 40) return SEGMENTS_MED;
  return SEGMENTS_NARROW;
}

/** Left edge of each segment, given their relative weights and the row's
 * start x / total width. A plain pure function (not computed inline during
 * render) so nothing mutates across the JSX `.map()` below. */
function segmentOffsets(weights: number[], total: number, startX: number, rowWidth: number): number[] {
  const offsets: number[] = [];
  for (let i = 0; i < weights.length; i++) {
    const prevOffset = i === 0 ? startX : offsets[i - 1];
    const prevWidth = i === 0 ? 0 : (weights[i - 1] / total) * rowWidth;
    offsets.push(prevOffset + prevWidth);
  }
  return offsets;
}

// Per-chip brightness jitter (cycling over 3 chips) so a tall stack doesn't
// read as one repeated tile.
const BRIGHTNESS_CYCLE = [1.04, 0.97, 1.01];

/** One side-on chip slice: a row of bevelled checker segments, alternating
 * a near-white tone with the row's colour gradient. `phase` flips which tone
 * leads, so each chip's pattern is rotated relative to the one below it. */
function ChipSideSlice(props: {
  x: number;
  y: number;
  width: number;
  height: number;
  phase: 0 | 1;
  lightGradId: string;
  colorGradId: string;
}) {
  const { x, y, width, height, phase, lightGradId, colorGradId } = props;
  const weights = segmentWeightsFor(width);
  const total = weights.reduce((sum, w) => sum + w, 0);
  const offsets = segmentOffsets(weights, total, x, width);
  return (
    <>
      {weights.map((weight, i) => {
        const segWidth = (weight / total) * width;
        const isLight = (i + phase) % 2 === 0;
        return (
          <rect
            key={i}
            x={offsets[i]}
            y={y}
            width={segWidth}
            height={height}
            rx={Math.min(1.5, height * 0.3)}
            fill={`url(#${isLight ? lightGradId : colorGradId})`}
          />
        );
      })}
    </>
  );
}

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
    chipThickness = 5,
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
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, "_") || "chip";
  const lightGradId = `chip-light-${safeId}`;
  const colorGradId = `chip-color-${safeId}`;
  const shadeGradId = `chip-shade-${safeId}`;
  const contactGradId = `chip-contact-${safeId}`;

  // The chip whose top edge faces open air rather than another chip: the
  // highest one on screen, which is the last one built for a positive stack
  // (grows up) and the first one for a negative stack (hangs from the top).
  const topExposedIndex = isPositive ? numChips - 1 : 0;

  const chips = [];
  for (let i = 0; i < numChips; i++) {
    const chipY = isPositive
      ? baseLine - chipThickness * (i + 1)
      : zeroLine + chipThickness * i;
    const delay = `${i * 60}ms`;
    const brightness = BRIGHTNESS_CYCLE[i % BRIGHTNESS_CYCLE.length];
    const isTopExposed = i === topExposedIndex;
    chips.push(
      <g
        key={`${id}-${i}`}
        className="chip-drop"
        style={{ animationDelay: delay, filter: `brightness(${brightness})` }}
      >
        <ChipSideSlice
          x={cx - rx}
          y={chipY}
          width={rx * 2}
          height={chipThickness}
          phase={(i % 2) as 0 | 1}
          lightGradId={lightGradId}
          colorGradId={colorGradId}
        />
        <rect
          x={cx - rx}
          y={chipY}
          width={rx * 2}
          height={1.5}
          fill={isTopExposed ? "#ffffff" : "#000000"}
          opacity={isTopExposed ? 0.35 : 0.55}
        />
      </g>,
    );
  }

  const stackTop = isPositive ? baseLine - chipThickness * numChips : zeroLine;
  const stackBottom = isPositive ? baseLine : zeroLine + chipThickness * numChips;

  return (
    <g>
      <defs>
        <linearGradient id={lightGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#d7dbd8" />
        </linearGradient>
        <linearGradient id={colorGradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={baseColor} />
          <stop offset="100%" stopColor={darkColor} />
        </linearGradient>
        {/* Cylindrical edge-darkening + a gloss sweep across the whole
            stack: the only cue for roundness now that there's no top face. */}
        <linearGradient id={shadeGradId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#000000" stopOpacity={0.5} />
          <stop offset="10%" stopColor="#000000" stopOpacity={0.08} />
          <stop offset="24%" stopColor="#000000" stopOpacity={0} />
          <stop offset="40%" stopColor="#000000" stopOpacity={0} />
          <stop offset="46%" stopColor="#ffffff" stopOpacity={0.3} />
          <stop offset="54%" stopColor="#ffffff" stopOpacity={0.08} />
          <stop offset="70%" stopColor="#000000" stopOpacity={0} />
          <stop offset="88%" stopColor="#000000" stopOpacity={0.08} />
          <stop offset="100%" stopColor="#000000" stopOpacity={0.5} />
        </linearGradient>
        <radialGradient id={contactGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" stopOpacity={0.5} />
          <stop offset="70%" stopColor="#000000" stopOpacity={0} />
        </radialGradient>
      </defs>
      {chips}
      <rect
        x={cx - rx}
        y={stackTop}
        width={rx * 2}
        height={stackBottom - stackTop}
        fill={`url(#${shadeGradId})`}
        pointerEvents="none"
      />
      <ellipse cx={cx} cy={stackBottom + 1} rx={rx * 0.95} ry={4} fill={`url(#${contactGradId})`} />
    </g>
  );
}
