"use client";

// Two players' running totals across the nights they both played, on one scale.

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

// The first is a solid line with round dots, the second a dashed one with square dots, so it isn't only a colour.
const A = "#7DFF62";
const B = "#E8C98F";
const square = ({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) => <rect key={index} x={(cx ?? 0) - 4} y={(cy ?? 0) - 4} width={8} height={8} fill={B} stroke="#070909" strokeWidth={1.5} />;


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
        <CartesianGrid stroke="rgba(255,255,255,0.05)" strokeDasharray="2 6" vertical={false} />
        <XAxis
          dataKey="n"
          tick={{ fill: "#C9C4B8", fontSize: 13 }}
          tickFormatter={(n: number) => (n === 0 ? "" : dateTick(data[n]?.date))}
          axisLine={false}
          tickLine={false}
          minTickGap={24}
        />
        <YAxis
          tick={{ fill: "#C9C4B8", fontSize: 13 }}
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
            const row = (name: string, line: string, total: number, net: number) => (
              <p className="flex items-center gap-2">
                <i className={`w-5 shrink-0 border-t-[3px] ${line}`} />
                <span className="max-w-[7rem] truncate">{name}</span>
                <b className="ml-auto pl-3 font-bold">{formatCurrency(total, true)}</b>
                {p.n > 0 && <span className="text-[13px] text-[#C9C4B8]">{formatCurrency(net, true)} that night</span>}
              </p>
            );
            return (
              <div className="rounded-xl bg-[#15171A] px-3 py-2 text-[14.5px] text-white shadow-[inset_0_0_0_1px_#59636B,0_10px_30px_#000]">
                <p className="mb-1 font-bold">{p.n === 0 ? "Start" : `Night ${p.n}, ${p.date}`}</p>
                {row(a, "border-[#7DFF62]", p.a, p.aNet)}
                {row(b, "border-dashed border-[#E8C98F]", p.b, p.bNet)}
              </div>
            );
          }}
        />
        <Line
          type="linear"
          dataKey="a"
          name={a}
          stroke={A}
          strokeWidth={2.5}
          dot={showDots ? { r: 4, fill: A, stroke: "#070909", strokeWidth: 2 } : false}
          activeDot={{ r: 6, stroke: "#070909", strokeWidth: 2 }}
          isAnimationActive={false}
        />
        <Line
          type="linear"
          dataKey="b"
          name={b}
          stroke={B}
          strokeWidth={2.5}
          dot={showDots ? square : false}
          strokeDasharray="7 5"
          activeDot={{ r: 6, stroke: "#070909", strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </LineChart>
      </ResponsiveContainer>
    </>
  );
}
