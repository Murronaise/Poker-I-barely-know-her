import { drawForGroup } from "@/lib/groups/settings-db";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSharedData } from "@/lib/shared-data";
import BackLink from "@/components/BackLink";
import AwardsNight from "@/components/AwardsNight";
import MarkWrapOpened from "@/components/MarkWrapOpened";
import { monthsInWords } from "@/components/SeasonChampions";
import YearChip from "@/components/recap-story/YearChip";
import { photosOf } from "@/lib/recap-story";
import Row from "@/components/vault/Row";
import ShareWrapButton from "@/components/ShareWrapButton";
import { computeQuarterAwards } from "@/lib/awards";
import { posterVersion } from "@/lib/poster-version";
import { gamesInSeason, isSeasonFinished, parseQuarterRouteParams, seasonStandings } from "@/lib/seasons";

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
  groupId,
}: {
  groupId: string;
  params: Promise<{ year: string; quarter: string }>;
}) {
  await drawForGroup(groupId);
  const { year: yearParam, quarter: quarterParam } = await params;
  const season = parseQuarterRouteParams(yearParam, quarterParam);
  if (!season) notFound();

  const now = new Date();
  // A quarter still in progress never gets a wrap — it has its own live
  // leaderboard already (Season Race on Home, SeasonChampions on the yearly
  // recap). This route is strictly a closing summary.
  if (!isSeasonFinished(season, now)) notFound();

  const { statGames: allGames, avatarMap } = await getSharedData(groupId);
  const seasonGames = gamesInSeason(allGames, season);
  if (seasonGames.length === 0) notFound();

  const wrap = computeQuarterAwards(allGames, season, now);

  const names = seasonStandings(allGames, season).map((p) => p.player);
  const months = monthsInWords(season.months ?? season.label);

  return (
    <main className="flex-1 overflow-x-hidden bg-[#070909] text-white md:min-h-0 md:overflow-y-auto">
      {/* Home stops offering it, however they got here. */}
      <MarkWrapOpened seasonId={season.id} />
      <div className="mx-auto w-full max-w-[520px] pb-10">
        <header className="flex min-h-14 items-center gap-1 pl-1.5 pr-5">
          <BackLink fallbackHref="/" fallbackLabel="Home" arrow />
          <h1 className="text-[22px] font-bold leading-tight">
            {months} {season.year}
          </h1>
        </header>
        <div className="bg-[radial-gradient(ellipse_at_50%_38%,#0b4a29_0%,#070909_72%)] px-5 pb-3 pt-3 text-center">
          <div className="mx-auto w-[min(260px,72%)]">
            <YearChip words={season.label.split(" ")[0]} names={names} photos={photosOf(avatarMap)} />
          </div>
          <p className="mt-4 text-balance text-[17px] font-semibold leading-snug">
            The season wrap: {wrap.gameCount} night{wrap.gameCount === 1 ? "" : "s"} and {names.length} player{names.length === 1 ? "" : "s"}.
          </p>
        </div>
        <div className="px-5">
          <AwardsNight heading="Who won what" awards={wrap.awards} avatarMap={avatarMap} share={<ShareWrapButton season={season} version={posterVersion(JSON.stringify(wrap))} />} />
          {wrap.awards.length === 0 && <p className="py-6 text-center text-[15px] font-medium text-[#C9C4B8]">Not enough nights this season to hand out any awards.</p>}
          <div className="mt-6">
            <Row icon="trophy" title={`See the full ${season.year} recap`} detail="The whole year, and its story" href={`/recap/${season.year}`} />
          </div>
        </div>
      </div>
    </main>
  );
}
