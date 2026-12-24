import { ImageResponse } from "next/og";
import { groupPicture } from "@/lib/groups/pictures";
import { DefaultCard, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg } from "@/lib/og-data";
import { computeQuarterAwards } from "@/lib/awards";
import { awardsPoster } from "@/lib/awards-poster";
import { isSeasonFinished, parseQuarterRouteParams } from "@/lib/seasons";

// The quarter's awards as a picture to share: GET /api/share/wrap/<year>/<quarter>
// (quarter: "q1".."q4"). The same drawing as the year's (/api/share/awards/<year>),
// but with four awards at most, so it's shorter. Public on purpose: it only shows
// what the public wrap page shows.
export const dynamic = "force-dynamic";

export const GET = groupPicture(async (sb, _req, { params }: { params: Promise<{ year: string; quarter: string }> }) => {
  const { year: yearParam, quarter: quarterParam } = await params;
  const notFound = async () =>
    new ImageResponse(<DefaultCard />, { ...(await ogOptions()), status: 404 });

  const season = parseQuarterRouteParams(yearParam, quarterParam);
  if (!season) return notFound();

  const now = new Date();
  if (!isSeasonFinished(season, now)) return notFound();

  const games = await fetchAllGamesForOg(sb).catch(() => null);
  if (!games) return notFound();
  let wrap;
  try {
    wrap = computeQuarterAwards(games, season, now);
  } catch {
    return notFound();
  }
  if (wrap.awards.length === 0) return notFound();

  return awardsPoster(sb, {
    title: [season.label, "Wrap"],
    note: `${season.months} · ${wrap.gameCount} night${wrap.gameCount === 1 ? "" : "s"}`,
    awards: wrap.awards,
  });
});
