"use client";

// Lifetime-profit chip-stack chart. Originally inline in the dashboard;
// extracted so the leaderboards "Overall Leader" landing can reuse the
// same visualization without duplicating the SVG chip-stack physics or
// the Recharts wiring.
//
// Self-contained: derives the per-player net-profit data from
// `historicalGames` at module load (it's hard-coded data — no Supabase
// dependency, safe to compute up front). Pass `players` to use a custom
// dataset (e.g., when the leaderboard switches to a non-overall slice in
// future).

import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { ArrowRight, Coins, TrendingUp } from "lucide-react";
import { useIsMounted } from "@/lib/use-hydration";
import { historicalGames, type HistoricalGame } from "@/lib/historical-games";
import { formatMoney } from "@/lib/money";

export type ChipChartPlayer = {
  name: string;
  /** Signed net profit. Negative pushes the chip stack into the red. */
  profit: number;
};

// =========================================================================
// Axis helpers
// =========================================================================

/**
 * Evenly spaced "nice" ticks (1 / 2 / 2.5 / 5 × 10ⁿ steps) from 0 up to just
 * above `maxValue`. Recharts picks uneven ticks (£0, £20, £40, £70) when the
 * domain max is an arbitrary number, so charts pass these explicitly.
 * `headroom` pads the top so the tallest bar never touches the frame.
 */
export function niceAxis(
  maxValue: number,
  targetSteps = 4,
  headroom = 1.15,
): { max: number; ticks: number[] } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) return { max: 10, ticks: [0, 5, 10] };
  const padded = maxValue * headroom;
  const rough = padded / targetSteps;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const f = rough / magnitude;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * magnitude;
  const steps = Math.max(1, Math.ceil(padded / step));
  const ticks = Array.from({ length: steps + 1 }, (_, i) => Number((i * step).toFixed(2)));
  return { max: ticks[ticks.length - 1], ticks };
}

/**
 * Signed variant of `niceAxis`: evenly spaced nice ticks spanning the lowest
 * loss to the highest win, always including 0. Falls back to `niceAxis` when
 * nothing is negative.
 */
export function niceSignedAxis(
  minValue: number,
  maxValue: number,
  targetSteps = 4,
  headroom = 1.15,
): { min: number; max: number; ticks: number[] } {
  const lo = Number.isFinite(minValue) ? Math.min(0, minValue) : 0;
  const hi = Number.isFinite(maxValue) ? Math.max(0, maxValue) : 0;
  if (lo === 0) {
    const { max, ticks } = niceAxis(hi, targetSteps, headroom);
    return { min: 0, max, ticks };
  }
  const span = (hi - lo) * headroom;
  const rough = span / (targetSteps + 1);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const f = rough / magnitude;
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * magnitude;
  const first = Math.floor((lo * headroom) / step);
  const last = Math.max(1, Math.ceil((hi * headroom) / step));
  const ticks: number[] = [];
  for (let i = first; i <= last; i++) ticks.push(Number((i * step).toFixed(2)));
  return { min: ticks[0], max: ticks[ticks.length - 1], ticks };
}

/** £ tick label without a trailing ".00" on whole numbers. */
const formatPoundTick = (val: number) =>
  Number.isInteger(val) ? `${val < 0 ? "−" : ""}£${Math.abs(val)}` : formatMoney(val);

/**
 * Track an element's rendered width. The ResizeObserver callback (not an
 * effect body) sets state, and React 19 runs the returned cleanup when the
 * node detaches.
 */
function useElementWidth<T extends HTMLElement>() {
  const [width, setWidth] = useState(0);
  const ref = useCallback((node: T | null) => {
    if (!node || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      setWidth((prev) => (prev === w ? prev : w));
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

// Desktop axis geometry (kept identical to the original layout).
const DEFAULT_Y_AXIS_WIDTH = 60;
// Narrowest category slot (px per player) before the chart stops squeezing
// and falls back to a horizontal scroller with a visible swipe hint.
const MIN_CATEGORY_SLOT = 24;
// Rotated labels longer than this get an ellipsis so the axis stays short.
const COMPACT_NAME_MAX = 8;

// =========================================================================
// Chip-stack SVG shape — drop-in custom shape for Recharts <Bar>.
// =========================================================================

type ChipStackProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  payload?: { name: string; profit: number };
};

const ChipStackShape = (props: ChipStackProps) => {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props;
  if (!payload || height === 0 || isNaN(height)) return null;

  // Recharts reports a negative bar either as (y = zero line, height > 0) or
  // (y = bar end, height < 0) depending on version; normalise to the top edge.
  const top = Math.min(y, y + height);
  const barHeight = Math.abs(height);

  const isPositive = payload.profit >= 0;
  const chipThickness = 10;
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
  const baseColor = isPositive ? "#22c55e" : "#ef4444";
  const darkColor = isPositive ? "#14532d" : "#7f1d1d";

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
        key={`${payload.name}-${i}`}
        className="chip-drop"
        style={{ animationDelay: delay }}
      >
        <ellipse cx={cx} cy={chipY + chipThickness} rx={rx} ry={ry} fill={darkColor} />
        <rect x={cx - rx} y={chipY} width={rx * 2} height={chipThickness} fill={darkColor} />
        <rect x={cx - rx} y={chipY} width={3} height={chipThickness} fill="#ffffff" opacity={0.8} />
        <rect x={cx + rx - 3} y={chipY} width={3} height={chipThickness} fill="#ffffff" opacity={0.8} />
        <rect x={cx - 3} y={chipY} width={6} height={chipThickness} fill="#ffffff" opacity={0.8} />
        <ellipse cx={cx} cy={chipY} rx={rx} ry={ry} fill={baseColor} />
        <ellipse cx={cx} cy={chipY} rx={rx * 0.75} ry={ry * 0.75} fill="transparent" stroke="#ffffff" strokeWidth={1.5} strokeDasharray="3 3" opacity={0.9} />
        <ellipse cx={cx} cy={chipY} rx={rx * 0.4} ry={ry * 0.4} fill={darkColor} opacity={0.3} />
      </g>
    );
  }

  // Negative stacks hang down: paint the deepest chip first so the chips
  // nearer the zero line overlap it, keeping the 3D perspective correct.
  return <g>{isPositive ? chips : chips.reverse()}</g>;
};

// =========================================================================
// Public component
// =========================================================================

type Props = {
  /** Override the dataset. Defaults to derived lifetime profit per player. */
  players?: ChipChartPlayer[];
  /** Dynamic games list to derive dataset from on the client side. */
  games?: HistoricalGame[];
};

/**
 * Build the default data — net lifetime profit per player, sorted with
 * the biggest winner on the left.
 */
export function buildDefaultDataWith(games: HistoricalGame[]): ChipChartPlayer[] {
  const byName = new Map<string, number>();
  for (const g of games) {
    if (!g || !g.players) continue;
    for (const p of g.players) {
      if (!p || !p.name) continue;
      byName.set(p.name, (byName.get(p.name) ?? 0) + (p.cashOut - p.buyIn));
    }
  }
  return [...byName.entries()]
    .map(([name, net]) => ({ name, profit: Number(net.toFixed(2)) }))
    .sort((a, b) => b.profit - a.profit);
}

function buildDefaultData(): ChipChartPlayer[] {
  return buildDefaultDataWith(historicalGames);
}

export default function LifetimeProfitChart({ players, games }: Props) {
  const isMounted = useIsMounted();
  // Measured box width drives the phone layout: rotated names + a slimmer
  // y-axis so every player fits without sideways scrolling.
  const [measureRef, boxWidth] = useElementWidth<HTMLDivElement>();
  const [scrolledToEnd, setScrolledToEnd] = useState(false);

  // `profit` is signed: the y-axis spans negative to positive so losers hang
  // below the £0 line.
  const chartData = useMemo(() => {
    const source = players ?? (games ? buildDefaultDataWith(games) : buildDefaultData());
    return source.map((p) => ({
      name: p.name,
      profit: p.profit,
    }));
  }, [players, games]);

  // ---- Layout -----------------------------------------------------------
  // Compact (phone) mode kicks in when a horizontal 12px name no longer fits
  // its category slot: names rotate -45°, drop to 10px, and the y-axis
  // narrows to just fit its labels, so all players fit the card width.
  const count = Math.max(1, chartData.length);
  const {
    min: yMin,
    max: yMax,
    ticks: yTicks,
  } = niceSignedAxis(
    Math.min(0, ...chartData.map((d) => d.profit)),
    Math.max(0, ...chartData.map((d) => d.profit)),
  );
  const longestName = Math.max(1, ...chartData.map((d) => d.name.length));
  const flatLabelPx = longestName * 7.5 + 12;
  const compact =
    boxWidth > 0 && (boxWidth - DEFAULT_Y_AXIS_WIDTH) / count < flatLabelPx;

  const xTickFont = compact ? 12 : 12;
  const shownNameChars = compact ? Math.min(longestName, COMPACT_NAME_MAX) : longestName;
  // Rotated label footprint: (length + font height) × sin 45°, plus the tick
  // offset. The desktop height matches Recharts' default (30).
  const xAxisHeight = compact
    ? Math.ceil((shownNameChars * 7 + xTickFont) * Math.SQRT1_2) + 12
    : 30;
  const yAxisWidth = compact
    ? Math.ceil(
        Math.max(formatPoundTick(yMax).length, formatPoundTick(yMin).length) * 6.6 + 14,
      )
    : DEFAULT_Y_AXIS_WIDTH;

  // Only a very large roster on a very narrow screen needs to scroll.
  const minChartWidth = yAxisWidth + 4 + count * MIN_CATEGORY_SLOT;
  const needsScroll = boxWidth > 0 && minChartWidth > boxWidth;

  let content: ReactNode = null;

  if (!isMounted) {
    content = (
      <div className="w-full h-full flex items-center justify-center text-white/20 font-bold">
        LOADING...
      </div>
    );
  } else if (chartData.length === 0) {
    content = (
      <div className="w-full h-full flex flex-col items-center justify-center text-white/40">
        <div className="relative mb-4 opacity-30">
          <Coins size={64} className="text-white" />
          <TrendingUp size={24} className="absolute -bottom-2 -right-2 text-[#39FF14]" />
        </div>
        <p className="text-sm font-bold tracking-widest uppercase">No Session Data Yet</p>
        <p className="text-xs text-white/30 mt-2 text-center max-w-[250px]">
          Play your first session to see player profit rankings here.
        </p>
      </div>
    );
  } else if (boxWidth > 0 || typeof ResizeObserver === "undefined") {
    // (While boxWidth is still 0 we render nothing for one frame, so the
    // chart never paints with the desktop axis and then snaps to compact.)
    const chart = (
      <ResponsiveContainer width="100%" height="100%" style={{ overflow: "visible" }}>
        <BarChart
          data={chartData}
          style={{ overflow: "visible" }}
          margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
          barCategoryGap={compact ? "12%" : "10%"}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
          <XAxis
            dataKey="name"
            stroke="#ffffff40"
            tick={
              compact
                ? { fill: "#ffffff80", fontSize: xTickFont, textAnchor: "end" }
                : { fill: "#ffffff80", fontSize: xTickFont }
            }
            tickFormatter={
              compact
                ? (name: string) =>
                    name.length > COMPACT_NAME_MAX
                      ? `${name.slice(0, COMPACT_NAME_MAX - 1)}…`
                      : name
                : undefined
            }
            angle={compact ? -45 : 0}
            height={xAxisHeight}
            axisLine={false}
            tickLine={false}
            interval={0}
            dy={compact ? 2 : 8}
          />
          <YAxis
            stroke="#ffffff40"
            tick={{ fill: "#ffffff80", fontSize: compact ? 11 : 13 }}
            tickFormatter={formatPoundTick}
            axisLine={false}
            tickLine={false}
            dx={compact ? -2 : -8}
            width={yAxisWidth}
            domain={[yMin, yMax]}
            ticks={yTicks}
            interval={0}
          />
          <ReferenceLine y={0} stroke="#ffffff55" strokeWidth={1} />
          <Tooltip
            cursor={{ fill: "rgba(57,255,20,0.05)" }}
            contentStyle={{
              backgroundColor: "rgba(14,17,23,0.95)",
              border: "1px solid rgba(255,255,255,0.15)",
              borderRadius: "12px",
              backdropFilter: "blur(8px)",
              color: "#FAFAFA",
            }}
            labelStyle={{ color: "#FAFAFA", fontWeight: 700 }}
            // Show the *real* signed profit; explicit ±/Win/Loss text so the
            // tooltip doesn't lean on colour alone (was green-only,
            // unreadable for protanopia/deuteranopia).
            formatter={(_value, _name, entry) => {
              const n = Number((entry?.payload as { profit?: number } | undefined)?.profit ?? 0);
              const label = n < 0 ? "Loss" : "Profit";
              return [
                <span
                  key="v"
                  style={{ color: n < 0 ? "#fca5a5" : "#39FF14", fontWeight: 700 }}
                >
                  {formatMoney(n, { signed: true })}
                </span>,
                label,
              ];
            }}
          />
          <Bar dataKey="profit" shape={<ChipStackShape />} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    );

    content = needsScroll ? (
      <>
        <div
          className="h-full overflow-x-auto overflow-y-hidden overscroll-x-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={(e) => {
            const el = e.currentTarget;
            setScrolledToEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
          }}
        >
          <div className="h-full" style={{ width: minChartWidth }}>
            {chart}
          </div>
        </div>
        {/* Visible scroll affordance: edge fade + "Swipe →" pill. Hidden
            once the user reaches the end of the row. */}
        <div
          aria-hidden
          className={`pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#0E1117] via-[#0E1117]/70 to-transparent transition-opacity duration-300 ${
            scrolledToEnd ? "opacity-0" : "opacity-100"
          }`}
        />
        <div
          aria-hidden
          className={`pointer-events-none absolute top-0 right-1 inline-flex items-center gap-1 rounded-full border border-[#39FF14]/30 bg-[#0E1117]/85 backdrop-blur px-2 py-0.5 text-[10px] font-bold tracking-widest uppercase text-[#39FF14]/80 transition-opacity duration-300 ${
            scrolledToEnd ? "opacity-0" : "opacity-100"
          }`}
        >
          <span className="pointer-fine:hidden">Swipe</span>
          <span className="hidden pointer-fine:inline">Scroll</span>
          <ArrowRight size={10} />
        </div>
      </>
    ) : (
      chart
    );
  }

  // Concise screen-reader summary: Recharts renders this as near-bare SVG,
  // so a sighted user reads the shape of the stack (who's up, who's down, by
  // roughly how much) at a glance, but there's nothing for a screen reader to
  // announce. One sentence stands in for that at-a-glance read.
  const chartSummary = useMemo(() => {
    if (chartData.length === 0) return "No session data yet.";
    const sorted = [...chartData].sort((a, b) => b.profit - a.profit);
    const top = sorted[0];
    const bottom = sorted[sorted.length - 1];
    return (
      `Bar chart of lifetime profit for ${chartData.length} player${chartData.length === 1 ? "" : "s"}, ` +
      `ranging from ${formatMoney(bottom.profit, { signed: true })} (${bottom.name}) ` +
      `to ${formatMoney(top.profit, { signed: true })} (${top.name}).`
    );
  }, [chartData]);

  return (
    <div ref={measureRef} className="relative w-full h-full">
      {chartData.length > 0 && <p className="sr-only">{chartSummary}</p>}
      {content}
    </div>
  );
}
