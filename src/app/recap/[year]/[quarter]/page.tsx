import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Sparkles } from "lucide-react";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import BackLink from "@/components/BackLink";
import AwardsNight from "@/components/AwardsNight";
import MarkWrapOpened from "@/components/MarkWrapOpened";
import ShareWrapButton from "@/components/ShareWrapButton";
import { computeQuarterAwards } from "@/lib/awards";
import { posterVersion } from "@/lib/poster-version";
import { gamesInSeason, isSeasonFinished, parseQuarterRouteParams } from "@/lib/seasons";

// Condensed quarterly "Season Wrap" (backlog F10) — same public data source
// and cache tag as /recap/[year], just scoped to one quarter and a smaller
// award set. Reuses AwardsNight.tsx's exact card grid/visual language.
export const revalidate = 300;

export async function generateMetadata({ params }: { params: Promise<{ year: string; quarter: string }> }): Promise<Metadata> {
  const { year, quarter } = await params;
  const season = parseQuarterRouteParams(year, quarter);
  if (!season) return { title: "Season wrap" };
  const title = `${season.months} ${season.year}: the season wrap`;
  return {
    title: `${season.label} wrap`,
    openGraph: { title, description: "Who won the season, and who picked up a trophy.", type: "website", siteName: "Poker Tracker" },
  };
}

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

  const { statGames: allGames, avatarMap } = await getSharedData(GROUP_ONE);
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

        <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-6" />

        {/* Title slide */}
        <header className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl px-5 py-6 md:px-8 md:py-8 mb-8">
          <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 w-64 h-64 rounded-full bg-[#39FF14]/20 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-12 w-72 h-72 rounded-full bg-cyan-400/15 blur-3xl" />
          <div className="relative flex items-end justify-between gap-4">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/30 border border-white/10">
                <Sparkles className="text-[#39FF14]" size={13} />
                <span className="text-sm font-bold text-white/80">
                  The season wrap
                </span>
              </div>
              <h1 className="mt-3 font-black tracking-tighter">
                <span className="block pb-1 whitespace-nowrap text-[2.75rem] leading-none min-[360px]:text-[3.25rem] md:text-[7rem] bg-gradient-to-br from-white via-[#39FF14] to-cyan-400 bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(57,255,20,0.25)]">
                  {season.months ?? season.label}
                </span>
                <span className="block text-3xl leading-none tracking-tight md:text-5xl">{season.year}</span>
              </h1>
            </div>
            <div className="text-right shrink-0">
              <p className="text-5xl md:text-6xl font-black tabular-nums leading-none text-[#39FF14]">
                {wrap.gameCount}
              </p>
              <p className="text-base font-bold text-white/75 mt-1">
                night{wrap.gameCount === 1 ? "" : "s"}
              </p>
            </div>
          </div>
        </header>

        <AwardsNight
          heading="Who won what"
          awards={wrap.awards}
          avatarMap={avatarMap}
          shareButton={<ShareWrapButton season={season} version={posterVersion(JSON.stringify(wrap))} />}
        />

        {wrap.awards.length === 0 && (
          <p className="text-[15px] text-white/70 text-center py-8 mb-6 rounded-2xl border border-dashed border-white/10 bg-white/[0.03]">
            Not enough nights this season to hand out any awards.
          </p>
        )}

        {/* "Next slide": the full year */}
        <Link
          href={`/recap/${season.year}`}
          className="group relative flex items-center justify-between gap-4 overflow-hidden rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl px-4 py-4 mb-4 transition-all hover:-translate-y-0.5 hover:border-[#39FF14]/50 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
        >
          <div className="min-w-0">
            <p className="text-lg md:text-xl font-black tracking-tight truncate">
              See the full {season.year} recap
            </p>
          </div>
          <span className="flex items-center justify-center w-10 h-10 rounded-full bg-[#39FF14]/10 border border-[#39FF14]/40 text-[#39FF14] shrink-0 transition-transform group-hover:translate-x-0.5">
            <ArrowRight size={18} />
          </span>
        </Link>
      </div>
    </main>
  );
}
