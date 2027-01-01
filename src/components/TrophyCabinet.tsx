"use client";

// The seasons a player has won, on their page: a belt for each quarter and a cup for each year. Tapping one
// opens that season's leaderboard. Shows nothing when they haven't won any.

import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";
import { formatMoney } from "@/lib/money";
import type { SeasonTrophy } from "@/lib/seasons";

export default function TrophyCabinet({ trophies }: { trophies: SeasonTrophy[] }) {
  if (trophies.length === 0) return null;
  const years = trophies.filter((t) => t.season.kind === "year").length;
  const quarters = trophies.length - years;

  return (
    <section aria-label="Seasons won" className="mt-7 px-5">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold leading-tight">Seasons won</h2>
        <span className="text-[15px] font-semibold text-[#C9C4B8]">
          {years > 0 && `${years} year${years === 1 ? "" : "s"}`}
          {years > 0 && quarters > 0 && ", "}
          {quarters > 0 && `${quarters} quarter${quarters === 1 ? "" : "s"}`}
        </span>
      </div>
      {trophies.map((t) => {
        const year = t.season.kind === "year";
        return (
          <Link key={t.season.id} href={`/leaderboards?season=${t.season.id}`} className={ROW}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed file */}
            <img src={year ? "/vault/trophies/cup.webp" : "/pictures/small/belt.webp"} alt="" width={56} height={56} loading="lazy" className="size-14 shrink-0 object-contain" />
            <RowWords title={t.season.label} detail={`Champion of the ${year ? "year" : "quarter"}`} />
            <span className="shrink-0 text-[17px] font-bold text-[#7DFF62]">{formatMoney(t.net, { signed: true })}</span>
            <ChevronRight size={16} aria-hidden="true" className="-ml-2 shrink-0 text-[#C9C4B8]" />
          </Link>
        );
      })}
    </section>
  );
}
