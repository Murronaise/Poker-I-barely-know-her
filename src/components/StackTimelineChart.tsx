"use client";

import { symbolHere } from "@/lib/groups/settings";
import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";
import { Activity } from "@/components/icons";
import CollapsibleSection from "@/components/CollapsibleSection";
import { formatMoney } from "@/lib/money";
import { useIsMounted } from "@/lib/use-hydration";
import type { StackTimeline } from "@/lib/stack-timeline";

/**
 * Backlog item R2: "chip stack over time" on the finished-game history page.
 * One stepped line per player showing the money they had on the table — up
 * on each buy-in/rebuy, down to £0 on a bust, and a jump on the right edge to
 * what they cashed out with. Built from the B10 event log (see
 * src/lib/stack-timeline.ts for what it can and can't know).
 *
 * Renders nothing when `timeline` is null (no log, or nothing worth drawing).
 * Tap a name underneath to light up just that player's line.
 */

// Bright-on-dark, easy to tell apart; the lime is the app's accent.
const COLORS = [
  "#7DFF62", "#38bdf8", "#E8C98F", "#E8C98F", "#A9B4BD",
  "#FF9F2E", "#2dd4bf", "#FF6F61", "#a3e635", "#e879f9",
];

const elapsed = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h${m.toString().padStart(2, "0")}` : `${m}m`;
};

export default function StackTimelineChart({ timeline }: { timeline: StackTimeline | null }) {
  const mounted = useIsMounted();
  const [focus, setFocus] = useState<string | null>(null);
  if (!timeline) return null;

  const { series, endMinutes } = timeline;
  const top = Math.max(...series.map((s) => s.peak));
  // Round the top of the axis up to a tidy £10/£25 so the gridlines read well.
  const step = top > 100 ? 50 : 25;
  const yMax = Math.ceil(top / step) * step;

  const summary =
    `Line chart of money on the table over the night for ${series.length} players. ` +
    series
      .map((s) => `${s.name} finished ${formatMoney(s.net, { signed: true })}${s.bustedAtMinutes !== null ? `, busted ${elapsed(s.bustedAtMinutes)} in` : ""}`)
      .join("; ") +
    ".";

  return (
    <CollapsibleSection
      title="Stack timeline"
      icon={<Activity className="text-[#7DFF62]" size={18} />}
      className="mb-4"
    >
      <p className="sr-only">{summary}</p>
      <p className="text-xs text-white/60 mb-2">
        Money each player had on the table through the night. Steps up on a buy-in or rebuy, drops to {symbolHere()}0 on a bust,
        and the far right shows what they cashed out with.
      </p>
      <div className="h-56 sm:h-64 w-full" aria-hidden="true">
        {mounted && (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
              <XAxis
                type="number"
                dataKey="minutes"
                domain={[0, endMinutes + 2]}
                tickCount={5}
                tickFormatter={(v: number) => elapsed(v)}
                stroke="#ffffff40"
                tick={{ fill: "#ffffff80", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                allowDecimals={false}
              />
              <YAxis
                type="number"
                dataKey="value"
                domain={[0, yMax]}
                tickCount={5}
                tickFormatter={(v: number) => `${symbolHere()}${v}`}
                stroke="#ffffff40"
                tick={{ fill: "#ffffff80", fontSize: 12 }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              {series.map((s, i) => {
                const dim = focus !== null && focus !== s.name;
                return (
                  <Line
                    key={s.name}
                    data={s.points}
                    dataKey="value"
                    type="linear"
                    stroke={COLORS[i % COLORS.length]}
                    strokeWidth={focus === s.name ? 3.5 : 2}
                    strokeOpacity={dim ? 0.15 : 0.95}
                    dot={false}
                    activeDot={false}
                    isAnimationActive={false}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {series.map((s, i) => {
          const on = focus === s.name;
          return (
            <button
              key={s.name}
              type="button"
              aria-pressed={on}
              onClick={() => setFocus(on ? null : s.name)}
              className={`inline-flex items-center gap-2 min-h-9 px-3 rounded-full border text-xs transition-colors ${
                on ? "border-white/40 bg-white/10" : "border-white/10 hover:bg-white/5"
              } ${focus !== null && !on ? "opacity-50" : ""}`}
            >
              <span
                className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: COLORS[i % COLORS.length] }}
                aria-hidden="true"
              />
              <span className="font-bold">{s.name}</span>
              <span className={`font-bold tabular-nums ${s.net < 0 ? "text-red-400" : "text-[#7DFF62]"}`}>
                {formatMoney(s.net, { signed: true })}
              </span>
              {s.bustedAtMinutes !== null && (
                <span className="text-white/60">out at {elapsed(s.bustedAtMinutes)}</span>
              )}
            </button>
          );
        })}
      </div>
    </CollapsibleSection>
  );
}
