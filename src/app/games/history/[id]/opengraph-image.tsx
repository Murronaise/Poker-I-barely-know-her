import { ImageResponse } from "next/og";
import { nightCard } from "@/lib/og-cards";
import { DefaultCard, OG_CONTENT_TYPE, OG_SIZE, money, netColor, ogOptions } from "@/lib/og";
import { fetchGameForOg } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { placed } from "@/lib/night-places";

// Link preview for a finished game: who won, who came next, and the pot.
export const alt = "Poker Tracker game results";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await fetchGameForOg(id).catch(() => null);
  if (!game || game.players.length === 0) return new ImageResponse(<DefaultCard />, await ogOptions());

  const ranked = placed(game.players);
  const winners = ranked.filter((p) => p.place === 1);
  const pot = game.totalPot || game.players.reduce((s, p) => s + p.buyIn, 0);
  const card = await nightCard({
    eyebrow: "Game result",
    tone: "money",
    date: formatGameDate(game.date, { weekday: true }) || game.date,
    detail: `${ranked.length} ${ranked.length === 1 ? "player" : "players"}, ${formatMoney(pot, { short: true })} in the pot`,
    winners: winners.map((p) => p.name),
    score: money(winners[0].net, true),
    rest: ranked.slice(winners.length).map((p) => ({ name: p.name, place: p.place, score: money(p.net, true), color: netColor(p.net) })),
  });
  return new ImageResponse(card, await ogOptions());
}
