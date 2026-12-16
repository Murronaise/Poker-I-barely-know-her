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
// (ChipGradientDefs, SideChip, ChipShade, ChipContactShadow, and LoneChip for
// a chip on its own) are exported so the blind-level timer, the how-it-works
// demos and the celebration animations, which are plain SVGs, draw the same
// chips.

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
  /** Height of one chip in px (wide bars add 2). Raise it to draw fewer chips
   *  on crowded charts. */
  chipThickness?: number;
};

const GREEN: ChipPalette = { base: "#22c55e", dark: "#14532d" };
const RED: ChipPalette = { base: "#ef4444", dark: "#7f1d1d" };

// White edge inserts painted round each chip, every chip turned a little
// further than the one under it, so the marks wind up the stack in a gentle
// spiral. Phone-width chips carry three inserts; wide desktop chips six half as
// long, so both are a third white.
const TURN_PER_CHIP = (15 * Math.PI) / 180;
const INSERT_HALF_ARC = (20 * Math.PI) / 180;
const WIDE_CHIP = 70;

/** Where the inserts facing the viewer fall on a chip `width` wide, as offsets
 * from its left edge. They foreshorten towards the sides, like paint on a
 * real cylinder. */
function visibleInserts(width: number, turn: number): { left: number; width: number }[] {
  const count = width >= WIDE_CHIP ? 6 : 3;
  const radius = width / 2;
  const halfArc = INSERT_HALF_ARC / (count / 3);
  const inserts: { left: number; width: number }[] = [];
  for (let k = 0; k < count; k++) {
    const raw = turn * TURN_PER_CHIP + (k * 2 * Math.PI) / count;
    const angle = Math.atan2(Math.sin(raw), Math.cos(raw));
    const from = Math.max(-Math.PI / 2, angle - halfArc);
    const to = Math.min(Math.PI / 2, angle + halfArc);
    if (to <= from) continue;
    const left = radius * (1 + Math.sin(from));
    const insertWidth = radius * (Math.sin(to) - Math.sin(from));
    if (insertWidth >= 0.8) inserts.push({ left, width: insertWidth });
  }
  return inserts;
}

// Per-chip brightness jitter (cycling over 3 chips) so a tall stack doesn't
// read as one repeated tile.
const BRIGHTNESS_CYCLE = [1.04, 0.97, 1.01];

/** One side-on chip slice: the row's colour with white edge inserts. `turn`
 * is how many chips' worth of twist it has. */
function ChipSideSlice(props: {
  x: number;
  y: number;
  width: number;
  height: number;
  turn: number;
  lightGradId: string;
  colorGradId: string;
}) {
  const { x, y, width, height, turn, lightGradId, colorGradId } = props;
  return (
    <>
      <rect x={x} y={y} width={width} height={height} rx={Math.min(2, height * 0.3)} fill={`url(#${colorGradId})`} />
      {visibleInserts(width, turn).map((insert) => (
        <rect
          key={insert.left}
          x={x + insert.left}
          y={y}
          width={insert.width}
          height={height}
          fill={`url(#${lightGradId})`}
        />
      ))}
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
 * One chip seen side-on: the striped edge plus the line along its top, which
 * is a highlight if the chip faces open air and a dark seam if another chip
 * sits on it. `index` is its place in the stack and varies the shade; `turn`
 * (defaults to `index`) sets how far round the spiral it is.
 */
export function SideChip({
  x,
  y,
  width,
  height,
  index,
  turn = index,
  topExposed,
  ids,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
  turn?: number;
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
        turn={turn}
        lightGradId={ids.light}
        colorGradId={ids.color}
      />
      <rect
        x={x}
        y={y}
        width={width}
        height={topExposed ? 1.5 : 2}
        fill={topExposed ? "#ffffff" : "#0E1117"}
        opacity={topExposed ? 0.35 : 0.9}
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

/**
 * A single side-on chip centred on (`cx`, `cy`), for chips that fly about on
 * their own. Put ChipGradientDefs with the same `ids` in the same <svg>.
 */
export function LoneChip({
  cx,
  cy,
  width,
  height,
  ids,
}: {
  cx: number;
  cy: number;
  width: number;
  height: number;
  ids: ChipGradientIds;
}) {
  const box = { x: cx - width / 2, y: cy - height / 2, width, height };
  return (
    <>
      {/* Turned so two edge marks show: one centred mark looks plain on a
          chip by itself. */}
      <SideChip {...box} index={0} turn={4} topExposed ids={ids} />
      <ChipShade {...box} ids={ids} />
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
    chipThickness: baseThickness = 7,
  } = props;
  if (!payload || height === 0 || isNaN(height)) return null;

  // Recharts reports a negative bar either as (y = zero line, height > 0) or
  // (y = bar end, height < 0) depending on version; normalise to the top edge.
  const top = Math.min(y, y + height);
  const barHeight = Math.abs(height);

  // Wide desktop bars need taller chips or they look like thin slats.
  const chipThickness = width >= WIDE_CHIP ? baseThickness + 2 : baseThickness;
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
          // Hanging stacks are built downwards, so their twist counts back.
          turn={isPositive ? i : -i}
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
