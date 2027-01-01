"use client";

// Every night they've played, oldest on the left: what it did to the total on top, and the night itself below.
// Slide a finger along it, or use the arrow keys, and the line above says which night that is.

import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";
import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import { formatGameDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { amountsUpTo } from "@/lib/chart-scale";

const W = 346;
const LEFT = 62;
const RIGHT = 340;
const [TOP, MID_TOP] = [14, 118];
const [LOW_TOP, LOW] = [146, 246];
const colour = (n: number) => (n < 0 ? "#ff6f61" : n > 0 ? "#7dff62" : "#c9c4b8");
const tone = (n: number) => (n < 0 ? "text-[#FF6F61]" : n > 0 ? "text-[#7DFF62]" : "");

export default function NightChart({ nights }: { nights: { id: string; date: string; net: number }[] }) {
  const fill = useId();
  const N = nights.length;
  const [picked, setPicked] = useState(N - 1);
  const at = Math.min(picked, N - 1);

  const totals: number[] = [];
  for (const n of nights) totals.push(Math.round(((totals.at(-1) ?? 0) + n.net) * 100) / 100);
  const high = Math.max(0, ...totals);
  const low = Math.min(0, ...totals);
  const step = amountsUpTo((high - low) / 3);
  const top = Math.ceil(high / step) * step;
  const bottom = low > -step * 0.4 ? low : Math.floor(low / step) * step;
  const most = amountsUpTo(Math.max(10, ...nights.map((n) => Math.abs(n.net))));
  const wide = (RIGHT - LEFT) / N;
  const x = (i: number) => LEFT + wide * (i + 0.5);
  const y = (v: number) => MID_TOP - ((v - bottom) / (top - bottom || 1)) * (MID_TOP - TOP);
  const level = (LOW_TOP + LOW) / 2;
  const tall = (v: number) => (Math.abs(v) / most) * ((LOW - LOW_TOP) / 2);
  const bar = Math.max(1.4, Math.min(18, wide * 0.72));
  const line = totals.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("L");
  const ink = colour(totals[N - 1] || 1);
  const marks: number[] = [];
  for (let v = Math.ceil(bottom / step) * step || 0; v <= top + 0.01; v += step) marks.push(v);

  const night = nights[at];
  const along = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setPicked(Math.max(0, Math.min(N - 1, Math.floor((((e.clientX - box.left) / box.width) * W - LEFT) / wide))));
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: N - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setPicked(Math.max(0, Math.min(N - 1, to)));
  };
  const mark = (v: number, h: number) => (
    <g key={`${v} ${h}`}>
      <text x={LEFT - 8} y={h + 4.5} textAnchor="end">
        {formatMoney(v, { signed: true, short: true })}
      </text>
      <path d={`M${LEFT} ${h.toFixed(1)}H${RIGHT}`} stroke="#ffffff1c" />
    </g>
  );

  return (
    <div>
      <div className="flex min-h-14 items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold leading-tight">{formatGameDate(night.date, { weekday: true })}</span>
          <span className="block text-[14.5px] leading-tight text-[#C9C4B8]">
            {totals[at] < 0 ? "Down" : "Up"} {formatMoney(Math.abs(totals[at]))} in all by then
          </span>
        </span>
        <span className={`shrink-0 text-[19px] font-bold ${tone(night.net)}`}>{formatMoney(night.net, { signed: true })}</span>
        <Link href={`/games/history/${night.id}`} aria-label={`See ${night.date}`} className="inline-flex min-h-11 shrink-0 items-center text-[14.5px] font-semibold text-[#7DFF62]">
          See it
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Go through the nights"
        aria-valuemin={1}
        aria-valuemax={N}
        aria-valuenow={at + 1}
        aria-valuetext={`${night.date}, ${formatMoney(night.net, { signed: true })}`}
        className="cursor-ew-resize touch-pan-y outline-offset-4"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          along(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) along(e);
        }}
        onKeyDown={keys}
      >
        <svg viewBox={`0 0 ${W} 268`} className="block w-full select-none overflow-visible" fill="#c9c4b8" fontSize="13" fontWeight="600" aria-hidden="true">
          <defs>
            <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor={ink} stopOpacity="0.3" />
              <stop offset="1" stopColor={ink} stopOpacity="0" />
            </linearGradient>
          </defs>
          {marks.map((v) => mark(v, y(v)))}
          {N > 1 && <path d={`M${x(0)} ${y(0)}L${line}L${x(N - 1)} ${y(0)}Z`} fill={`url(#${fill})`} />}
          <path d={`M${line}${N > 1 ? "" : "h.1"}`} fill="none" stroke={ink} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
          {mark(most, LOW_TOP)}
          {mark(0, level)}
          {mark(-most, LOW)}
          {nights.map((n, i) => (
            <rect
              key={n.id}
              x={(x(i) - bar / 2).toFixed(2)}
              y={(n.net > 0 ? level - tall(n.net) : level).toFixed(1)}
              width={bar.toFixed(2)}
              height={Math.max(1.5, tall(n.net)).toFixed(1)}
              rx={Math.min(2, bar / 3).toFixed(1)}
              fill={colour(n.net)}
              opacity={i === at ? 1 : 0.72}
              stroke={i === at ? "#fbf2e0" : undefined}
              strokeWidth="1.4"
            />
          ))}
          <path d={`M${x(at)} ${TOP - 6}V${LOW + 4}`} stroke="#fbf2e0" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.75" />
          <circle cx={x(at)} cy={y(totals[at])} r="5.5" fill="#fbf2e0" />
          <text x={LEFT} y="264">
            {formatGameDate(nights[0].date)}
          </text>
          {N > 1 && (
            <text x={RIGHT} y="264" textAnchor="end">
              {formatGameDate(nights[N - 1].date)}
            </text>
          )}
        </svg>
      </div>
    </div>
  );
}
