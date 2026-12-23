"use client";

// What a player has won, on their page: a belt for each quarter and a cup for
// each year. Tapping one opens that season's leaderboard. Shows nothing when
// they haven't won any.

import Link from "next/link";
import type { CSSProperties } from "react";
import { Trophy } from "lucide-react";
import { OnShelf, Shelves } from "@/components/Shelf";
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
      <Shelves>
        {trophies.map((t, i) => {
          const isYear = t.season.kind === "year";
          const net = formatMoney(t.net, { signed: true });
          return (
            <li
              key={t.season.id}
              className="rise-in"
              style={{ "--rise-delay": `${Math.min(i, 8) * 50}ms` } as CSSProperties}
            >
              <Link
                href={`/leaderboards?season=${t.season.id}`}
                aria-label={`${t.season.label} ${isYear ? "year" : "quarter"} champion, ${net}`}
                className="block h-full rounded-xl transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <OnShelf picture={isYear ? "cup" : "belt"} colour="yellow" name={t.season.label} line={net} />
              </Link>
            </li>
          );
        })}
      </Shelves>
    </section>
  );
}
