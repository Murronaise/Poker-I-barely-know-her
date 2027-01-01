"use client";

// The pot-per-night chip stacks on Stats, in their own file so the chart library
// is only fetched once the page is up (see StatsClient).

import { symbolHere } from "@/lib/groups/settings";
import { useCallback, useMemo, useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { ArrowLeft } from "@/components/icons";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { niceAxis } from "@/components/LifetimeProfitChart";
import { ChipStackShape } from "@/components/ChipStackShape";
import { formatCurrency } from "@/lib/format";

// Narrowest slot (px per session) before the pot chart stops squeezing bars
// and falls back to a horizontal scroller with a visible swipe hint.
const MIN_SESSION_SLOT = 27;

// Pot-size chips: cyan like the old flat bars, with the biggest pot in neon
// green. Defined once so the chart doesn't rebuild them on every render.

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
  const [olderToTheLeft, setOlderToTheLeft] = useState(true);
  const [swiped, setSwiped] = useState(false);
  // A long history opens on the latest nights. Swipe back for the older ones.
  const startAtLatest = useCallback((el: HTMLDivElement | null) => {
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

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
          key={chartNeedsScroll ? "long" : "fits"}
          ref={chartNeedsScroll ? startAtLatest : undefined}
          className={
            chartNeedsScroll
              ? "h-full overflow-x-auto overflow-y-hidden overscroll-x-contain [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              : "h-full"
          }
          onScroll={
            chartNeedsScroll
              ? (e) => {
                  const el = e.currentTarget;
                  setOlderToTheLeft(el.scrollLeft > 4);
                  if (el.scrollLeft + el.clientWidth < el.scrollWidth - 12) setSwiped(true);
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
                margin={{ top: 12, right: chartNeedsScroll ? 0 : chartCompact ? 8 : 16, bottom: 0, left: chartNeedsScroll ? 8 : 0 }}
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
                  // Beside the latest nights when there's more to swipe back to.
                  orientation={chartNeedsScroll ? "right" : "left"}
                  stroke="#ffffff40"
                  tick={{ fill: "#ffffff80", fontSize: chartTickFont }}
                  tickFormatter={(val: number) => `${symbolHere()}${val}`}
                  axisLine={false}
                  tickLine={false}
                  dx={(chartCompact ? 2 : 6) * (chartNeedsScroll ? 1 : -1)}
                  width={chartYAxisWidth}
                  domain={[0, potAxisMax]}
                  ticks={potAxisTicks}
                  interval={0}
                />
                <Tooltip
                  cursor={{ fill: "rgba(232,201,143,0.08)" }}
                  contentStyle={{
                    backgroundColor: "rgba(10,14,20,0.95)",
                    border: "1px solid rgba(232,201,143,0.35)",
                    borderRadius: "12px",
                    backdropFilter: "blur(8px)",
                    boxShadow: "0 0 18px rgba(232,201,143,0.18)",
                    color: "#FBF2E0",
                  }}
                  labelStyle={{ color: "#FBF2E0", fontWeight: 700 }}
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
                      colour={(row) => (row.id === biggestId ? "neon" : "cyan")}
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
        <div className="w-full h-full flex items-center justify-center text-sm font-bold text-cyan-300/50">
          Counting the till…
        </div>
      )}
      {chartNeedsScroll ? (
        <>
          <div
            aria-hidden
            className={`pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-[#070909] via-[#070909]/70 to-transparent transition-opacity duration-300 ${
              olderToTheLeft ? "opacity-100" : "opacity-0"
            }`}
          />
          <div
            aria-hidden
            className={`pointer-events-none absolute top-0 left-1 inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-[#070909]/85 backdrop-blur px-2 py-0.5 text-xs font-bold text-cyan-300 shadow-[0_0_12px_rgba(232,201,143,0.25)] transition-opacity duration-300 ${
              swiped ? "opacity-0" : "opacity-100"
            }`}
          >
            <ArrowLeft size={12} />
            <span>Older nights</span>
          </div>
        </>
      ) : null}
    </div>
  );
}
