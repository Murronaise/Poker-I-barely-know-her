"use client";

// Profile row listing the seasons (quarters and years) a player has won.
// Renders nothing when they have none.

import Link from "next/link";
import type { CSSProperties } from "react";
import { Trophy } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { SeasonTrophy } from "@/lib/seasons";

export default function TrophyCabinet({ trophies }: { trophies: SeasonTrophy[] }) {
  if (trophies.length === 0) return null;
  const years = trophies.filter((t) => t.season.kind === "year").length;
  const quarters = trophies.length - years;

  return (
    <section
      aria-label="Trophy cabinet"
      className="rise-in bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5 mb-4"
    >
      <div className="flex items-center gap-2 mb-3">
        <div className="p-1.5 rounded-lg bg-yellow-400/10 border border-yellow-400/30 shrink-0">
          <Trophy size={14} className="text-yellow-400" />
        </div>
        <h2 className="text-sm md:text-base font-black tracking-widest uppercase">Trophy cabinet</h2>
        <span className="ml-auto text-xs font-bold tracking-widest uppercase text-white/55">
          {years > 0 && `${years} year${years === 1 ? "" : "s"}`}
          {years > 0 && quarters > 0 && " · "}
          {quarters > 0 && `${quarters} quarter${quarters === 1 ? "" : "s"}`}
        </span>
      </div>
      <div className="flex gap-2 overflow-x-auto md:flex-wrap pb-2 border-b-2 border-yellow-400/20 shadow-[0_6px_12px_-8px_rgba(250,204,21,0.35)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {trophies.map((t, i) => {
          const isYear = t.season.kind === "year";
          return (
            <div
              key={t.season.id}
              className="rise-in shrink-0"
              style={{ "--rise-delay": `${Math.min(i, 8) * 50}ms` } as CSSProperties}
            >
              <Link
                href={`/leaderboards?season=${t.season.id}`}
                aria-label={`${t.season.label} ${isYear ? "year" : "quarter"} champion, ${formatMoney(t.net, { signed: true })}`}
                className={`flex items-center gap-2.5 min-h-11 rounded-xl border px-3 py-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] hover:border-[#39FF14]/60 ${
                  isYear
                    ? "border-yellow-400/40 bg-yellow-400/10 shadow-[0_0_16px_rgba(250,204,21,0.15)]"
                    : "border-[#39FF14]/25 bg-[#39FF14]/[0.06]"
                }`}
              >
                <Trophy
                  size={isYear ? 20 : 16}
                  className={
                    isYear
                      ? "text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]"
                      : "text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.5)]"
                  }
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-black tracking-widest uppercase text-white leading-tight whitespace-nowrap">
                    {t.season.label}
                  </p>
                  <p className="text-xs font-bold tracking-widest uppercase text-white/55 leading-tight whitespace-nowrap tabular-nums">
                    {isYear ? "Year" : t.season.label.split(" ")[0]} · {formatMoney(t.net, { signed: true })}
                  </p>
                </div>
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
