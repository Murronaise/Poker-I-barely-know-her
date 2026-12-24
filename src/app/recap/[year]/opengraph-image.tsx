import { ImageResponse } from "next/og";
import { DefaultCard, OG_CONTENT_TYPE, OG_SIZE, ogOptions } from "@/lib/og";
import { recapCard } from "@/lib/og-cards";
import { fetchAllGamesForOg } from "@/lib/og-data";
import { gamesInSeason, parseSeasonId } from "@/lib/seasons";

// Link preview for /recap/<year>: the year's biggest winner plus headline stats.
export const alt = "Poker Tracker yearly recap";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ year: string }> }) {
  const { year } = await params;
  const season = /^\d{4}$/.test(year) ? parseSeasonId(year) : null;
  const games = season ? gamesInSeason(await fetchAllGamesForOg().catch(() => []), season) : [];
  if (games.length === 0) return new ImageResponse(<DefaultCard />, await ogOptions());
  return new ImageResponse(await recapCard({ eyebrow: `${year} recap`, heading: `${year}'s biggest winner`, games }), await ogOptions());
}
