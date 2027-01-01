import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import Picture from "@/components/Picture";
import type { PointsRecord } from "@/lib/points-night";

/** Points nights, kept apart from the money. Opens the league they count towards. */
export default function PointsRecordCard({ record: { played, won, points } }: { record: PointsRecord }) {
  return (
    <Link
      href="/leaderboards?category=the-league"
      className="group relative mb-4 flex min-h-[4.75rem] items-center gap-3 overflow-hidden rounded-2xl border border-[#a78bfa]/35 bg-[linear-gradient(110deg,rgba(167,139,250,0.18),rgba(255,255,255,0.04)_65%)] py-3 pl-4 pr-3 transition-all hover:border-[#a78bfa]/70 hover:shadow-[0_0_20px_rgba(167,139,250,0.3)]"
    >
      <span className="relative min-w-0 flex-1">
        <span className="block text-sm font-bold text-[#ddd6fe]">Points nights</span>
        <span className="block text-lg font-black leading-tight">
          Played {played}, won {won}
        </span>
        <span className="block text-sm text-white/65 tabular-nums">
          {points} league {points === 1 ? "point" : "points"} from them
        </span>
      </span>
      <span className="relative block h-14 w-14 shrink-0">
        <Picture name="league" className="absolute inset-0 h-full w-full object-contain" />
      </span>
      <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-white/50 transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}
