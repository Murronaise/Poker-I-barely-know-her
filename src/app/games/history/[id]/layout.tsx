import type { Metadata } from "next";
import { fetchGameForOg } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { money } from "@/lib/og";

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
  const ranked = game.players
    .map((p) => ({ name: p.name, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);
  const winner = ranked[0];
  const title = `${date}: ${winner.name} wins ${money(winner.net, true)}`;
  const description = `${game.players.length} players · ${money(game.totalPot)} pot · ${ranked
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
