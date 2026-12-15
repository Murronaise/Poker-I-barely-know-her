import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { getSharedData } from "@/lib/shared-data";
import BackLink from "@/components/BackLink";
import AwardsNight from "@/components/AwardsNight";
import MarkWrapOpened from "@/components/MarkWrapOpened";
import ShareWrapButton from "@/components/ShareWrapButton";
import { computeQuarterAwards } from "@/lib/awards";
import { gamesInSeason, isSeasonFinished, parseQuarterRouteParams } from "@/lib/seasons";

// Condensed quarterly "Season Wrap" (backlog F10) — same public data source
// and cache tag as /recap/[year], just scoped to one quarter and a smaller
// award set. Reuses AwardsNight.tsx's exact card grid/visual language.
export const revalidate = 300;

export default async function QuarterWrapPage({
  params,
}: {
  params: Promise<{ year: string; quarter: string }>;
}) {
  const { year: yearParam, quarter: quarterParam } = await params;
  const season = parseQuarterRouteParams(yearParam, quarterParam);
  if (!season) notFound();

  const now = new Date();
  // A quarter still in progress never gets a wrap — it has its own live
  // leaderboard already (Season Race on Home, SeasonChampions on the yearly
  // recap). This route is strictly a closing summary.
  if (!isSeasonFinished(season, now)) notFound();

  const { statGames: allGames, avatarMap } = await getSharedData();
  const seasonGames = gamesInSeason(allGames, season);
  if (seasonGames.length === 0) notFound();

  const wrap = computeQuarterAwards(allGames, season, now);

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-4xl mx-auto">
        {/* Marks this quarter's wrap as opened (localStorage) so the Home
            banner stops surfacing it — same effect whether the player got
            here from the banner, a push tap, or a direct link. */}
        <MarkWrapOpened seasonId={season.id} />

        <BackLink fallbackHref="/" fallbackLabel="Dashboard" className="mb-6" />

        <AwardsNight
          heading={`${season.label} Season Wrap`}
          subtitle={`${season.months} · ${wrap.gameCount} session${wrap.gameCount === 1 ? "" : "s"} played`}
          awards={wrap.awards}
          avatarMap={avatarMap}
          shareButton={<ShareWrapButton season={season} />}
        />

        {wrap.awards.length === 0 && (
          <p className="text-sm text-white/50 text-center py-8">
            Not enough happened this quarter for a wrap yet.
          </p>
        )}

        <Link
          href={`/recap/${season.year}`}
          className="inline-flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50 hover:text-white/80 transition-colors"
        >
          See the full {season.year} recap
          <ArrowRight size={12} />
        </Link>
      </div>
    </main>
  );
}
