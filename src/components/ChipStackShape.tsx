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
// The chips are drawn side-on (a dead-on elevation of the stack, no top
// face/ellipse): a bird's-eye view reads fine for a stack growing up but wrong
// for one hanging below a zero line (UI-1). The pieces that make up that look
// (ChipGradientDefs, SideChip, ChipShade, ChipContactShadow) are exported so
// the blind-level timer and the how-it-works demos, which are plain SVGs, draw
// the same chips. ChipDisc below is the one flat top-down icon left, for the
// single chips that hop between players in the settle-up demo.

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
 * One flat top-down chip (side wall, white edge stripes, top face with dashed
 * ring), for a lone chip used as an icon. Stacks use SideChip instead.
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

export type ChipGradientIds = {
  light: string;
  color: string;
  shade: string;
  contact: string;
};

/** Gradient ids for one stack. `key` must be unique among the SVGs on the page. */
export function chipGradientIds(key: string): ChipGradientIds {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, "_") || "chip";
  return {
    light: `chip-light-${safeKey}`,
    color: `chip-color-${safeKey}`,
    shade: `chip-shade-${safeKey}`,
    contact: `chip-contact-${safeKey}`,
  };
}

/** The gradients SideChip, ChipShade and ChipContactShadow paint with. */
export function ChipGradientDefs({ ids, palette }: { ids: ChipGradientIds; palette: ChipPalette }) {
  return (
    <defs>
      <linearGradient id={ids.light} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#d7dbd8" />
      </linearGradient>
      <linearGradient id={ids.color} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={palette.base} />
        <stop offset="100%" stopColor={palette.dark} />
      </linearGradient>
      {/* Cylindrical edge-darkening + a gloss sweep across the whole
          stack: the only cue for roundness now that there's no top face. */}
      <linearGradient id={ids.shade} x1="0" y1="0" x2="1" y2="0">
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
      <radialGradient id={ids.contact} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#000000" stopOpacity={0.5} />
        <stop offset="70%" stopColor="#000000" stopOpacity={0} />
      </radialGradient>
    </defs>
  );
}

/**
 * One chip seen side-on: the checkered edge plus the line along its top, which
 * is a highlight if the chip faces open air and a shadow if another chip sits
 * on it. `index` is its place in the stack and varies the pattern.
 */
export function SideChip({
  x,
  y,
  width,
  height,
  index,
  topExposed,
  ids,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
  topExposed: boolean;
  ids: ChipGradientIds;
}) {
  return (
    <g style={{ filter: `brightness(${BRIGHTNESS_CYCLE[index % BRIGHTNESS_CYCLE.length]})` }}>
      <ChipSideSlice
        x={x}
        y={y}
        width={width}
        height={height}
        phase={(index % 2) as 0 | 1}
        lightGradId={ids.light}
        colorGradId={ids.color}
      />
      <rect
        x={x}
        y={y}
        width={width}
        height={1.5}
        fill={topExposed ? "#ffffff" : "#000000"}
        opacity={topExposed ? 0.35 : 0.55}
      />
    </g>
  );
}

/** The rounding-and-gloss overlay. Lay it over one chip or a whole stack. */
export function ChipShade({
  x,
  y,
  width,
  height,
  ids,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  ids: ChipGradientIds;
}) {
  return <rect x={x} y={y} width={width} height={height} fill={`url(#${ids.shade})`} pointerEvents="none" />;
}

/** The soft shadow under a stack of chips `width` wide whose bottom is at `y`. */
export function ChipContactShadow({
  cx,
  y,
  width,
  ids,
}: {
  cx: number;
  y: number;
  width: number;
  ids: ChipGradientIds;
}) {
  return <ellipse cx={cx} cy={y + 1} rx={(width / 2) * 0.95} ry={4} fill={`url(#${ids.contact})`} />;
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
  const colours = palette ? palette(payload) : isPositive ? GREEN : RED;
  const id = String(payload[idKey] ?? "");
  const ids = chipGradientIds(id);

  // The chip whose top edge faces open air rather than another chip: the
  // highest one on screen, which is the last one built for a positive stack
  // (grows up) and the first one for a negative stack (hangs from the top).
  const topExposedIndex = isPositive ? numChips - 1 : 0;

  const chips = [];
  for (let i = 0; i < numChips; i++) {
    const chipY = isPositive
      ? baseLine - chipThickness * (i + 1)
      : zeroLine + chipThickness * i;
    chips.push(
      <g key={`${id}-${i}`} className="chip-drop" style={{ animationDelay: `${i * 60}ms` }}>
        <SideChip
          x={cx - rx}
          y={chipY}
          width={rx * 2}
          height={chipThickness}
          index={i}
          topExposed={i === topExposedIndex}
          ids={ids}
        />
      </g>,
    );
  }

  const stackTop = isPositive ? baseLine - chipThickness * numChips : zeroLine;
  const stackBottom = isPositive ? baseLine : zeroLine + chipThickness * numChips;

  return (
    <g>
      <ChipGradientDefs ids={ids} palette={colours} />
      {chips}
      <ChipShade x={cx - rx} y={stackTop} width={rx * 2} height={stackBottom - stackTop} ids={ids} />
      <ChipContactShadow cx={cx} y={stackBottom} width={rx * 2} ids={ids} />
    </g>
  );
}
