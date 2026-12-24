"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { formatMoney } from "@/lib/money";

type Night = { id: string; date: string; net: number };

const PLOT = 150;
/** Room above and below the plot for the figure on the tallest bar. */
const LABEL = 16;
/** This many always fit on a phone. More scroll sideways. */
const SQUEEZE = 10;

/**
 * One bar per night, oldest to newest: wins stand up from the zero line,
 * losses hang below it. Each bar opens that night. Long histories scroll
 * sideways and start at the latest night.
 */
export default function NightBars({ nights }: { nights: Night[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [nights.length]);

  const high = Math.max(0, ...nights.map((n) => n.net));
  const low = Math.min(0, ...nights.map((n) => n.net));
  const span = high - low || 1;
  const zero = LABEL + (high / span) * PLOT;
  // Dates read "4 Dec 2026"; the year shows only on nights from another year.
  const latestYear = nights[nights.length - 1]?.date.split(" ")[2];

  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-3 md:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1 mb-2">
        <h2 className="text-sm md:text-lg font-black tracking-widest uppercase">Night by night</h2>
        <p className="text-xs font-bold text-white/55 tabular-nums">
          {high > 0 && <>Best {formatMoney(high, { signed: true })}</>}
          {high > 0 && low < 0 && " · "}
          {low < 0 && <>Worst {formatMoney(low, { signed: true })}</>}
        </p>
      </div>
      <div ref={scroller} className="overflow-x-auto">
        {/* px-1: the figures reach 4px past the end bars, which used to make
            the row scroll (and show a scrollbar) even when every bar fits. */}
        <ol className="relative flex min-w-full px-1">
          {nights.map((night, i) => {
            const up = night.net >= 0;
            const height = Math.max(3, (Math.abs(night.net) / span) * PLOT);
            const [day, month, year] = night.date.split(" ");
            const figure = Math.round(Math.abs(night.net));
            return (
              <li key={night.id} className={`flex-1 max-w-16 md:max-w-none ${nights.length > SQUEEZE ? "min-w-9" : "min-w-0"}`}>
                <Link
                  href={`/games/history/${night.id}`}
                  aria-label={`${night.date}: ${formatMoney(night.net, { signed: true })}. Open that night.`}
                  className="group block rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
                >
                  <div className="relative" style={{ height: PLOT + LABEL * 2 }}>
                    <span className="absolute inset-x-0 h-px bg-white/25" style={{ top: zero }} />
                    <motion.span
                      initial={reduceMotion ? false : { scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.45, delay: Math.min(i, 12) * 0.05, ease: "easeOut" }}
                      className={`absolute inset-x-1 md:inset-x-[22%] rounded-md group-hover:brightness-125 bg-gradient-to-b ${
                        up ? "from-[#39FF14] to-[#39FF14]/30" : "from-red-400/30 to-red-400"
                      }`}
                      style={{ height, top: up ? zero - height : zero, originY: up ? 1 : 0 }}
                    />
                    <span
                      className={`absolute -inset-x-1 text-center text-xs font-black tabular-nums ${up ? "text-[#39FF14]" : "text-red-400"}`}
                      style={{ top: up ? zero - height - LABEL : zero + height + 1 }}
                    >
                      {figure === 0 ? "0" : `${up ? "+" : "−"}${figure}`}
                    </span>
                  </div>
                  <span className="block text-center text-xs leading-tight text-white/60 whitespace-nowrap">
                    {day}
                    <br />
                    {month}
                    {year !== latestYear && (
                      <>
                        <br />
                        {`’${year?.slice(-2)}`}
                      </>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
