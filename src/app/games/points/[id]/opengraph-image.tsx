import { ImageResponse } from "next/og";
import { nightCard } from "@/lib/og-cards";
import { DefaultCard, OG, OG_CONTENT_TYPE, OG_SIZE, ogOptions } from "@/lib/og";
import { formatGameDate } from "@/lib/format";
import { chipCount, placings, type PointsPlacing } from "@/lib/points-night";
import { fetchPointsNight } from "@/lib/points-nights-db";
import { supabase } from "@/lib/supabase";

// Link preview for a points night: who won, who came next, and no pounds.
export const alt = "Poker Tracker points night results";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

const scoreOf = (p: PointsPlacing) => (p.points === null ? "Guest" : `${p.points} ${p.points === 1 ? "pt" : "pts"}`);

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const night = await fetchPointsNight(supabase, id).catch(() => null);
  if (!night || night.players.length === 0) return new ImageResponse(<DefaultCard />, await ogOptions());
  const rows = placings(night.players, night.startingChips);
  const winners = rows.filter((r) => r.place === 1);
  const card = await nightCard({
    eyebrow: "Points night",
    tone: "points",
    date: formatGameDate(new Date(night.playedAt), { weekday: true }),
    detail: `${rows.length} players, ${chipCount(night.startingChips)} chips each`,
    winners: winners.map((r) => r.name),
    score: scoreOf(winners[0]),
    rest: rows.slice(winners.length).map((r) => ({ name: r.name, place: r.place, score: scoreOf(r), color: r.points === null ? OG.muted : "#C4B5FD" })),
  });
  return new ImageResponse(card, await ogOptions());
}
