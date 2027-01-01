"use client";

// Everyone's money on the table through the night, ending on what they cashed out with. One line is lit at a time
// (yours to start with), and every line ends at a name, so nothing rests on telling colours apart.

import { useState } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { symbolHere } from "@/lib/groups/settings";
import { formatMoney } from "@/lib/money";
import type { StackTimeline } from "@/lib/stack-timeline";

const WIDE = 350;
const LINES = 262;
const TOP = 12;
/** Room for a name at the end of each line. */
const NAME = 17;

const elapsed = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h}h ${m.toString().padStart(2, "0")}m` : `${m}m`;
};

export default function StackTimelineChart({ timeline, me, avatarMap }: { timeline: StackTimeline; me: string[]; avatarMap: Record<string, string | undefined> }) {
  const { series, endMinutes } = timeline;
  const [lit, setLit] = useState<string | null>(series.find((s) => me.includes(s.name.toLowerCase()))?.name ?? null);
  const tall = Math.max(170, series.length * NAME);
  const peak = Math.max(1, ...series.map((s) => s.peak));
  const step = peak > 400 ? 200 : peak > 100 ? 50 : 20;
  const most = Math.ceil(peak / step) * step;
  const x = (minutes: number) => 34 + (minutes / Math.max(1, endMinutes)) * (LINES - 34);
  const y = (pounds: number) => TOP + (1 - pounds / most) * tall;

  // Names sit level with their line's end, pushed apart where they'd touch.
  const ends = series.map((s) => ({ name: s.name, at: y(s.points.at(-1)?.value ?? 0), to: 0 })).sort((a, b) => a.at - b.at);
  ends.forEach((e, i) => (e.to = Math.max(e.at, i ? ends[i - 1].to + NAME : TOP)));
  for (let i = ends.length - 1, floor = TOP + tall; i >= 0; i--, floor -= NAME) ends[i].to = Math.min(ends[i].to, floor);

  const inOrder = [...series].sort((a, b) => Number(a.name === lit) - Number(b.name === lit));
  return (
    <section aria-labelledby="chips-through-the-night" className="mt-7">
      <h2 id="chips-through-the-night" className="text-[19px] font-bold leading-tight">Chips through the night</h2>
      <p className="sr-only">
        {series.map((s) => `${s.name} finished ${formatMoney(s.net, { signed: true })}${s.bustedAtMinutes !== null ? `, out at ${elapsed(s.bustedAtMinutes)}` : ""}`).join("; ")}.
      </p>
      <svg viewBox={`0 0 ${WIDE} ${TOP + tall + 26}`} className="mt-3 block w-full overflow-visible" aria-hidden="true">
        {[most, most / 2, 0].map((pounds) => (
          <g key={pounds}>
            <path d={`M34 ${y(pounds)}H${LINES}`} stroke="#ffffff1f" />
            <text x="0" y={y(pounds) + 4.5} fontSize="13" fontWeight="600" fill="#C9C4B8">
              {symbolHere()}
              {pounds}
            </text>
          </g>
        ))}
        {inOrder.map((s) => {
          const on = s.name === lit;
          const end = ends.find((e) => e.name === s.name)!;
          return (
            <g key={s.name} fill="none" stroke={on ? "#7DFF62" : "#FBF2E0"} strokeOpacity={on ? 1 : lit ? 0.3 : 0.6} strokeWidth={on ? 3.5 : 1.6} strokeLinejoin="round">
              <path d={`M${s.points.map((p) => `${x(Math.min(p.minutes, endMinutes)).toFixed(1)} ${y(p.value).toFixed(1)}`).join("L")}`} />
              <path d={`M${LINES} ${end.at}L${LINES + 12} ${end.to}`} strokeWidth="1" />
              <text x={LINES + 16} y={end.to + 4.5} fontSize="13" fontWeight={on ? 700 : 600} fill={on ? "#7DFF62" : "#FBF2E0"} stroke="none">
                {s.name.length > 10 ? `${s.name.slice(0, 9)}…` : s.name}
              </text>
            </g>
          );
        })}
        <text x="34" y={TOP + tall + 20} fontSize="13" fontWeight="600" fill="#C9C4B8">Start</text>
        <text x={LINES} y={TOP + tall + 20} fontSize="13" fontWeight="600" fill="#C9C4B8" textAnchor="end">{elapsed(endMinutes)}</text>
      </svg>
      <div role="group" aria-label="Light up one person's line" className="mt-2">
        {series.map((s) => {
          const on = lit === s.name;
          return (
            <button key={s.name} type="button" aria-pressed={on} onClick={() => setLit(on ? null : s.name)} className="flex min-h-12 w-full items-center gap-3 border-b border-white/[0.08] text-left">
              <PlayerAvatar name={s.name} avatarUrl={avatarMap[s.name]} size={30} festiveHat="none" className={`rounded-full ${on ? "ring-[3px] ring-[#7DFF62]" : ""}`} />
              <span className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${on ? "text-[#7DFF62]" : "text-white"}`}>{s.name}</span>
              {s.bustedAtMinutes !== null && <span className="text-[14.5px] font-medium text-[#C9C4B8]">out at {elapsed(s.bustedAtMinutes)}</span>}
              <b className={`text-[15px] font-bold ${s.net < 0 ? "text-[#FF6F61]" : "text-[#7DFF62]"}`}>{formatMoney(s.net, { signed: true })}</b>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[14.5px] font-medium leading-snug text-[#C9C4B8]">Each line goes up with a buy-in, down to nothing on a bust, and ends on what they cashed out. Tap a name to light it up.</p>
    </section>
  );
}
