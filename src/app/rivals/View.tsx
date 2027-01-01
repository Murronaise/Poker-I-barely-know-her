import { drawForGroup } from "@/lib/groups/settings-db";
import type { Metadata } from "next";
import { getSharedData } from "@/lib/shared-data";
import {
  computeHeadToHead,
  computeRivalRecords,
  listRivalPlayers,
  resolvePlayerName,
  topRivalryPairs,
} from "@/lib/rivalries";
import RivalsView from "@/components/RivalsView";
import { gamesIn, spansOf } from "@/lib/spans";

type Search = Promise<{ [key: string]: string | string[] | undefined }>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// A link to one pair shows their head to head picture. No reading needed: a
// pair without enough nights together gets the site's own picture instead.
export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const sp = await searchParams;
  const [a, b] = [first(sp.a)?.trim(), first(sp.b)?.trim()];
  if (!a || !b || a.length > 40 || b.length > 40) return { title: "Rivals" };
  const title = `${a} v ${b}`;
  const image = `/api/share/rivalry?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
  return {
    title,
    openGraph: { title, description: "Who comes out ahead when they're both at the table?", type: "website", siteName: "Poker Tracker", images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

// Head-to-head between two players: /rivals?a=Toby&b=Kai.
// With no players picked it opens on the pair who've shared the most tables;
// with only `a` it picks a's most frequent opponent.
export default async function RivalsPage({
  searchParams,
  groupId,
}: {
  groupId: string;
  searchParams: Search;
}) {
  await drawForGroup(groupId);
  // Public data only: read from the shared server cache, no database call.
  const { statGames: games, avatarMap } = await getSharedData(groupId);
  const params = await searchParams;

  const players = listRivalPlayers(games);
  const pairs = topRivalryPairs(games, 6);

  let a = resolvePlayerName(games, first(params.a));
  let b = resolvePlayerName(games, first(params.b));
  if (!a && !b && pairs[0]) {
    a = pairs[0].a;
    b = pairs[0].b;
  }
  if (a && (!b || b.toLowerCase() === a.toLowerCase())) {
    const mostShared = computeRivalRecords(games, a).sort(
      (x, y) => y.sharedGames - x.sharedGames || x.opponent.localeCompare(y.opponent),
    )[0];
    b = mostShared?.opponent ?? null;
  }
  if (!a && b) {
    a = computeRivalRecords(games, b).sort((x, y) => y.sharedGames - x.sharedGames)[0]?.opponent ?? null;
  }

  // ?when=2026 or ?when=3m counts only those of the nights they shared.
  const now = new Date();
  const together = a && b ? games.filter((g) => [a, b].every((n) => g.players.some((p) => p.name.trim().toLowerCase() === n!.toLowerCase()))) : [];
  const spans = spansOf(together, now);
  const span = spans.find((s) => s.key === first(params.when))?.key ?? "all";
  const h2h = a && b ? computeHeadToHead(gamesIn(games, span, now), a, b) : null;

  return (
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-y-auto">
      <RivalsView players={players.map((p) => p.name)} h2h={h2h} pairs={pairs} avatarMap={avatarMap} spans={spans} span={span} />
    </main>
  );
}
