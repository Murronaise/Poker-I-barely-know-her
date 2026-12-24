"use client";

// Cumulative poker net for two players across the games they both played.
// Two series on one £ axis: A in the site's neon green, B in cyan (picked
// for CVD separation from the green; names are also in the legend and the
// tooltip so identity never rests on colour alone).

import { symbolHere } from "@/lib/groups/settings";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import type { SharedGame } from "@/lib/rivalries";
import { formatCurrency, formatGameDate } from "@/lib/format";
import { RIVAL_A_COLOR, RIVAL_B_COLOR } from "@/components/rival-colors";


function poundTick(v: number): string {
  const abs = Math.abs(v);
  const s = abs >= 1000 ? `${symbolHere()}${(abs / 1000).toFixed(1)}k` : `${symbolHere()}${Math.round(abs)}`;
  return v < 0 ? `−${s}` : s;
}

type Point = { n: number; date: string; a: number; b: number; aNet: number; bNet: number };

export default function RivalryChart({ games, a, b }: { games: SharedGame[]; a: string; b: string }) {
  const data: Point[] = [
    { n: 0, date: "Start", a: 0, b: 0, aNet: 0, bNet: 0 },
    ...games.map((g, i) => ({
      n: i + 1,
      date: g.date,
      a: Math.round(g.aCumulative * 100) / 100,
      b: Math.round(g.bCumulative * 100) / 100,
      aNet: g.aNet,
      bNet: g.bNet,
    })),
  ];
  // Across more than one year, "Nov 2024" says more than "11 Nov".
  const yearOf = (d: string) => formatGameDate(d).split(" ")[2];
  const oneYear = games.length < 2 || yearOf(games[0].date) === yearOf(games[games.length - 1].date);
  const dateTick = (d: string | undefined) =>
    oneYear ? formatGameDate(d, { year: false }) : formatGameDate(d).split(" ").slice(1).join(" ");
  const showDots = games.length <= 24;

  // Concise screen-reader summary standing in for the line shapes a sighted
  // user reads at a glance: who's ahead right now and by how much.
  const last = data[data.length - 1];
  const chartSummary =
    games.length === 0
      ? `No shared nights yet between ${a} and ${b}.`
      : last.a === last.b
        ? `Line chart of cumulative profit for ${a} and ${b} across ${games.length} shared night${games.length === 1 ? "" : "s"}. Currently tied at ${formatCurrency(last.a, true)}.`
        : `Line chart of cumulative profit for ${a} and ${b} across ${games.length} shared night${games.length === 1 ? "" : "s"}. ${
            last.a > last.b ? a : b
          } currently leads by ${formatCurrency(Math.abs(last.a - last.b))}.`;

  return (
    <>
      <p className="sr-only">{chartSummary}</p>
      <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 24, bottom: 0, left: 0 }}>
        <defs>
          {/* Soft neon bloom under each rival's line (static, no animation). */}
          {/* userSpaceOnUse: a flat line has a zero-height bounding box, which would blank an objectBoundingBox filter. */}
          <filter id="rival-glow" filterUnits="userSpaceOnUse">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="2 6" vertical={false} />
        <XAxis
          dataKey="n"
          tick={{ fill: "#ffffff70", fontSize: 12, fontWeight: 700 }}
          tickFormatter={(n: number) => (n === 0 ? "" : dateTick(data[n]?.date))}
          axisLine={false}
          tickLine={false}
          minTickGap={24}
        />
        <YAxis
          tick={{ fill: "#ffffff70", fontSize: 12, fontWeight: 700 }}
          tickFormatter={poundTick}
          axisLine={false}
          tickLine={false}
          width={52}
        />
        <ReferenceLine y={0} stroke="rgba(255,255,255,0.3)" strokeDasharray="4 4" />
        <Tooltip
          cursor={{ stroke: "rgba(255,255,255,0.3)", strokeWidth: 1, strokeDasharray: "3 3" }}
          content={({ active, payload }) => {
            const p = payload?.[0]?.payload as Point | undefined;
            if (!active || !p) return null;
            const row = (name: string, color: string, total: number, net: number) => (
              <div
                className="flex items-center gap-2 tabular-nums rounded-lg bg-black/30 pl-2 pr-2 py-1"
                style={{ boxShadow: `inset 3px 0 0 ${color}` }}
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
                <span className="font-bold text-white/90 truncate max-w-[7rem]">{name}</span>
                <span className="ml-auto pl-3 font-black text-white">{formatCurrency(total, true)}</span>
                {p.n > 0 && (
                  <span className="text-white/60 text-xs">({formatCurrency(net, true)})</span>
                )}
              </div>
            );
            return (
              <div className="relative overflow-hidden rounded-xl border border-white/15 bg-[#0E1117]/95 backdrop-blur-md px-3 py-2.5 text-sm shadow-[0_10px_30px_rgba(0,0,0,0.5)] min-w-[13rem]">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 inset-x-3 h-px"
                  style={{ background: `linear-gradient(to right, transparent, ${RIVAL_A_COLOR}, ${RIVAL_B_COLOR}, transparent)` }}
                />
                <p className="text-sm font-black text-white/75 mb-2">
                  {p.n === 0 ? "Start" : `Night ${p.n}, ${p.date}`}
                </p>
                <div className="flex flex-col gap-1">
                  {row(a, RIVAL_A_COLOR, p.a, p.aNet)}
                  {row(b, RIVAL_B_COLOR, p.b, p.bNet)}
                </div>
              </div>
            );
          }}
        />
        <Line
          type="linear"
          dataKey="a"
          name={a}
          stroke={RIVAL_A_COLOR}
          strokeWidth={2.5}
          filter="url(#rival-glow)"
          dot={showDots ? { r: 4, fill: RIVAL_A_COLOR, stroke: "#0E1117", strokeWidth: 2 } : false}
          activeDot={{ r: 6, stroke: "#0E1117", strokeWidth: 2 }}
          animationDuration={900}
        />
        <Line
          type="linear"
          dataKey="b"
          name={b}
          stroke={RIVAL_B_COLOR}
          strokeWidth={2.5}
          filter="url(#rival-glow)"
          dot={showDots ? { r: 4, fill: RIVAL_B_COLOR, stroke: "#0E1117", strokeWidth: 2 } : false}
          activeDot={{ r: 6, stroke: "#0E1117", strokeWidth: 2 }}
          animationDuration={900}
        />
      </LineChart>
      </ResponsiveContainer>
    </>
  );
}
