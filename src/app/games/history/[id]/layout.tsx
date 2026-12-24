import type { Metadata } from "next";
import { fetchGameForOg } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { placed } from "@/lib/night-places";
import { money } from "@/lib/og";
import { nameList } from "@/lib/winner-words";

// Metadata only: sets the browser-tab / home-screen title for this section
// ("Game | Poker Tracker" via the root template) and the link-preview text
// that goes with opengraph-image.tsx. Renders children as-is.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const game = await fetchGameForOg(id).catch(() => null);
  if (!game || game.players.length === 0) return { title: "Game" };

  const date = formatGameDate(game.date, { weekday: true }) || game.date;
  const ranked = placed(game.players);
  const winners = ranked.filter((p) => p.place === 1);
  const title = `${date}: ${nameList(winners.map((p) => p.name))} ${winners.length > 1 ? "shared it" : "won"}, ${money(winners[0].net, true)}${winners.length > 1 ? " each" : ""}`;
  const description = `${game.players.length} players, ${formatMoney(game.totalPot, { short: true })} in the pot. ${ranked
    .slice(0, 3)
    .map((p) => `${p.name} ${money(p.net, true)}`)
    .join(", ")}`;
  return {
    title: "Game",
    description,
    openGraph: { title, description, type: "website", siteName: "Poker Tracker" },
  };
}

export default function GameHistoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
