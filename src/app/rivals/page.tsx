import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchEffectiveGames } from "@/lib/game-store";
import {
  computeHeadToHead,
  computeRivalRecords,
  listRivalPlayers,
  resolvePlayerName,
  topRivalryPairs,
} from "@/lib/rivalries";
import BackLink from "@/components/BackLink";
import RivalsView from "@/components/RivalsView";

// Head-to-head between two players: /rivals?a=Toby&b=Kai.
// With no players picked it opens on the pair who've shared the most tables;
// with only `a` it picks a's most frequent opponent.
export default async function RivalsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sb = await createSupabaseServerClient();
  const games = await fetchEffectiveGames(sb);
  const params = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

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

  const h2h = a && b ? computeHeadToHead(games, a, b) : null;

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-5xl mx-auto">
        <BackLink fallbackHref="/leaderboards" fallbackLabel="Leaderboards" className="mb-4" />
        <RivalsView players={players.map((p) => p.name)} h2h={h2h} pairs={pairs} />
      </div>
    </main>
  );
}
