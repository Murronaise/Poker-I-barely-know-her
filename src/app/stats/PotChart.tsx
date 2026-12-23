"use client";

// The pot-per-night chip stacks on Stats, in their own file so the chart library
// is only fetched once the page is up (see StatsClient).

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { niceAxis } from "@/components/LifetimeProfitChart";
import { ChipStackShape, type ChipPalette } from "@/components/ChipStackShape";
import { formatCurrency } from "@/lib/format";

// Narrowest slot (px per session) before the pot chart stops squeezing bars
// and falls back to a horizontal scroller with a visible swipe hint.
const MIN_SESSION_SLOT = 22;

// Pot-size chips: cyan like the old flat bars, with the biggest pot in neon
// green. Defined once so the chart doesn't rebuild them on every render.
const POT_CHIPS: ChipPalette = { base: "#22d3ee", dark: "#155e75" };
const BIGGEST_POT_CHIPS: ChipPalette = { base: "#39FF14", dark: "#14532d" };

/** Track an element's width from a ResizeObserver callback (not an effect
 *  body); React 19 runs the returned cleanup when the node detaches. */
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

export type PotRow = {
  id: string;
  pot: number;
  short: string;
  dayLabel: string;
  monthLabel: string;
  year: string;
  full: string;
};

export default function PotChart({
  data,
  meta,
  multiYear,
  biggestId,
}: {
  data: PotRow[];
  meta: Map<string, PotRow>;
  multiYear: boolean;
  biggestId?: string;
}) {
  const router = useRouter();
  const [chartBoxRef, chartBoxWidth] = useElementWidth<HTMLDivElement>();
  const [chartScrolledToEnd, setChartScrolledToEnd] = useState(false);

  const chartCompact = chartBoxWidth > 0 && chartBoxWidth < 520;
  const chartTickFont = chartCompact ? 12 : 13;
  const chartYAxisWidth = chartCompact ? 44 : 60;
  const { max: potAxisMax, ticks: potAxisTicks } = useMemo(
    () => niceAxis(Math.max(0, ...data.map((d) => d.pot)), 4, 1.1),
    [data],
  );
  // Fit the card width; only a long history on a narrow phone scrolls.
  const chartMinWidth = chartYAxisWidth + 16 + data.length * MIN_SESSION_SLOT;
  const chartNeedsScroll = chartBoxWidth > 0 && chartMinWidth > chartBoxWidth;
  // Width each session gets on the axis. When a one-line date ("31 Dec") won't
  // fit in that width with a small gap, the date is stacked over two lines
  // (day, then month) so no chip stack is left without its label.
  const chartSlotWidth = chartNeedsScroll
    ? MIN_SESSION_SLOT
    : chartBoxWidth > 0 && data.length > 0
      ? Math.max(0, chartBoxWidth - chartYAxisWidth - (chartCompact ? 8 : 16)) / data.length
      : 0;
  // Widest one-line date is about 3.2em; 3.4em plus a 6px gap is the cutoff.
  const chartStackedLabels = chartSlotWidth < chartTickFont * 3.4 + 6;

  return (
    <div ref={chartBoxRef} className="relative h-[260px]">
      {chartBoxWidth > 0 || typeof ResizeObserver === "undefined" ? (
        <div
          className={
            chartNeedsScroll
              ? "h-full overflow-x-auto overflow-y-hidden overscroll-x-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              : "h-full"
          }
          onScroll={
            chartNeedsScroll
              ? (e) => {
                  const el = e.currentTarget;
                  setChartScrolledToEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4);
                }
              : undefined
          }
        >
          <div className="h-full" style={chartNeedsScroll ? { width: chartMinWidth } : undefined}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                // Chips drop in from above the plot; don't clip them.
                style={{ overflow: "visible" }}
                margin={{ top: 12, right: chartCompact ? 8 : 16, bottom: 0, left: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                <XAxis
                  dataKey="id"
                  stroke="#ffffff40"
                  fontSize={chartTickFont}
                  // Every session gets its label: Recharts' own
                  // thinning (preserveStartEnd) silently dropped some,
                  // so the custom tick below draws all of them, stacked
                  // over two lines when a one-line date won't fit.
                  interval={0}
                  tick={(props: { x: number | string; y: number | string; payload: { value: unknown } }) => {
                    const row = meta.get(String(props.payload.value));
                    const lines =
                      chartStackedLabels && row?.monthLabel
                        ? [row.dayLabel, row.monthLabel]
                        : [row?.short ?? ""];
                    return (
                      <g transform={`translate(${props.x},${props.y})`}>
                        {lines.map((text, i) => (
                          <text
                            key={i}
                            dy={12 + 13 * i}
                            textAnchor="middle"
                            fill="#ffffff80"
                            fontSize={chartTickFont}
                          >
                            {text}
                          </text>
                        ))}
                        {multiYear && row?.year ? (
                          <text dy={12 + 13 * lines.length} textAnchor="middle" fill="#ffffff80" fontSize={12}>
                            {row.year}
                          </text>
                        ) : null}
                      </g>
                    );
                  }}
                  height={chartStackedLabels ? (multiYear ? 48 : 34) : multiYear ? 38 : 30}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  stroke="#ffffff40"
                  tick={{ fill: "#ffffff80", fontSize: chartTickFont }}
                  tickFormatter={(val: number) => `£${val}`}
                  axisLine={false}
                  tickLine={false}
                  dx={chartCompact ? -2 : -6}
                  width={chartYAxisWidth}
                  domain={[0, potAxisMax]}
                  ticks={potAxisTicks}
                  interval={0}
                />
                <Tooltip
                  cursor={{ fill: "rgba(34,211,238,0.08)" }}
                  contentStyle={{
                    backgroundColor: "rgba(10,14,20,0.95)",
                    border: "1px solid rgba(34,211,238,0.35)",
                    borderRadius: "12px",
                    backdropFilter: "blur(8px)",
                    boxShadow: "0 0 18px rgba(34,211,238,0.18)",
                    color: "#FAFAFA",
                  }}
                  labelStyle={{ color: "#FAFAFA", fontWeight: 700 }}
                  labelFormatter={(id) => meta.get(String(id))?.full ?? String(id)}
                  formatter={(value) => [formatCurrency(Number(value)), "Pot"]}
                />
                <Bar
                  dataKey="pot"
                  shape={
                    <ChipStackShape
                      valueKey="pot"
                      idKey="id"
                      // A long history means lots of chips; thicker ones
                      // keep the drawing light on a phone.
                      chipThickness={data.length > 40 ? 9 : 7}
                      palette={(row) => (row.id === biggestId ? BIGGEST_POT_CHIPS : POT_CHIPS)}
                    />
                  }
                  isAnimationActive={false}
                  className="cursor-pointer"
                  onClick={(bar) => {
                    const id = (bar?.payload as { id?: string } | undefined)?.id;
                    if (id) router.push(`/games/history/${id}`);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <div className="w-full h-full flex items-center justify-center font-mono text-xs font-bold tracking-[0.3em] uppercase text-cyan-300/50">
          Counting the till…
        </div>
      )}
      {chartNeedsScroll ? (
        <>
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-[#0E1117] via-[#0E1117]/70 to-transparent transition-opacity duration-300 ${
              chartScrolledToEnd ? "opacity-0" : "opacity-100"
            }`}
          />
          <div
            aria-hidden
            className={`pointer-events-none absolute top-0 right-1 inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-[#0E1117]/85 backdrop-blur px-2 py-0.5 font-mono text-xs font-bold tracking-[0.12em] uppercase text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.25)] transition-opacity duration-300 ${
              chartScrolledToEnd ? "opacity-0" : "opacity-100"
            }`}
          >
            <span className="pointer-fine:hidden">Swipe</span>
            <span className="hidden pointer-fine:inline">Scroll</span>
            <ArrowRight size={10} />
          </div>
        </>
      ) : null}
    </div>
  );
}
