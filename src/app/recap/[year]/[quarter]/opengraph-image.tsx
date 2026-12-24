import { ImageResponse } from "next/og";
import { DefaultCard, OG_CONTENT_TYPE, OG_SIZE, ogOptions } from "@/lib/og";
import { recapCard } from "@/lib/og-cards";
import { fetchAllGamesForOg } from "@/lib/og-data";
import { gamesInSeason, isSeasonFinished, parseQuarterRouteParams } from "@/lib/seasons";

// Link preview for a season's wrap, /recap/<year>/<quarter>. Like the page, only once it's over.
export const alt = "Poker Tracker season wrap";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ year: string; quarter: string }> }) {
  const { year, quarter } = await params;
  const season = parseQuarterRouteParams(year, quarter);
  const games = season && isSeasonFinished(season, new Date()) ? gamesInSeason(await fetchAllGamesForOg().catch(() => []), season) : [];
  if (!season || games.length === 0) return new ImageResponse(<DefaultCard />, await ogOptions());
  return new ImageResponse(
    await recapCard({ eyebrow: `${season.months} ${season.year}`, heading: "The season's biggest winner", games }),
    await ogOptions(),
  );
}
