import { drawForGroup } from "@/lib/groups/settings-db";
import Link from "@/lib/groups/nav";
import { notFound } from "next/navigation";
import { Play } from "@/components/icons";
import { getSharedData } from "@/lib/shared-data";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatCurrency, gameDateKey } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { nameList } from "@/lib/winner-words";
import { profileSlug } from "@/lib/registered-players";
import { pointsNightDate, pointsYear } from "@/lib/points-night";
import BackLink from "@/components/BackLink";
import SeasonChampions from "@/components/SeasonChampions";
import { yearChampions } from "@/lib/seasons";
import AwardsNight from "@/components/AwardsNight";
import ShareAwardsButton from "@/components/ShareAwardsButton";
import YearChip from "@/components/recap-story/YearChip";
import { photosOf } from "@/lib/recap-story";
import BoardRow from "@/components/vault/BoardRow";
import BigFacts from "@/components/vault/BigFacts";
import { Heading, RowWords } from "@/components/vault/Row";
import { posterVersion } from "@/lib/poster-version";
import { computeAwards } from "@/lib/awards";
import { AWARDS } from "@/lib/award-list";


function parseYear(input: string): number | null {
  const n = parseInt(input, 10);
  if (!Number.isFinite(n) || n < 2000 || n > 2100) return null;
  return n;
}

function yearOfDate(humanDate: string): number | null {
  const d = new Date(humanDate);
  if (!Number.isFinite(d.getTime())) return null;
  return d.getFullYear();
}

export default async function YearlyRecapPage({
  params,
  groupId,
}: {
  groupId: string;
  params: Promise<{ year: string }>;
}) {
  await drawForGroup(groupId);
  const { year: yearParam } = await params;
  const year = parseYear(yearParam);
  if (!year) notFound();

  const { statGames: allGames, pointsNights, avatarMap } = await getSharedData(groupId);
  const games = allGames.filter((g) => yearOfDate(g.date) === year);
  if (games.length === 0) notFound();

  // ---- Derived stats ------------------------------------------------------
  const totalGames = games.length;
  const totalPot = games.reduce((sum, g) => sum + g.totalPot, 0);
  const totalFood = games.reduce(
    (sum, g) => sum + g.players.reduce((s, p) => s + p.food, 0),
    0,
  );
  const uniquePlayers = new Set(games.flatMap((g) => g.players.map((p) => p.name))).size;

  // Per-player aggregates for the year.
  type Agg = {
    name: string;
    sessions: number;
    netLifetime: number;
    food: number;
    bestSingle: number;
    bestSingleDate: string;
    worstSingle: number;
    worstSingleDate: string;
  };
  const aggMap = new Map<string, Agg>();
  for (const g of games) {
    for (const p of g.players) {
      const net = p.cashOut - p.buyIn;
      let a = aggMap.get(p.name);
      if (!a) {
        a = {
          name: p.name,
          sessions: 0,
          netLifetime: 0,
          food: 0,
          bestSingle: -Infinity,
          bestSingleDate: "",
          worstSingle: Infinity,
          worstSingleDate: "",
        };
        aggMap.set(p.name, a);
      }
      a.sessions += 1;
      a.netLifetime += net;
      a.food += p.food;
      if (net > a.bestSingle) { a.bestSingle = net; a.bestSingleDate = g.date; }
      if (net < a.worstSingle) { a.worstSingle = net; a.worstSingleDate = g.date; }
    }
  }
  const aggs = [...aggMap.values()];

  // Everyone level at the top, not just whoever was added up first.
  const most = (score: (a: Agg) => number) => {
    const best = Math.max(...aggs.map(score));
    return aggs.filter((a) => Math.abs(score(a) - best) < 0.005).sort((a, b) => a.name.localeCompare(b.name));
  };
  const moneyPrinter = most((a) => a.netLifetime);
  const biggestLoser = most((a) => -a.netLifetime);
  const ironStomach = most((a) => a.sessions);
  const foodie = most((a) => a.food);

  // Single-night superlatives.
  let biggestPotGame = games[0];
  let biggestSingleWin: { player: string; net: number; date: string; id: string } | null = null;
  let biggestSingleLoss: { player: string; net: number; date: string; id: string } | null = null;
  for (const g of games) {
    if (g.totalPot > biggestPotGame.totalPot) biggestPotGame = g;
    for (const p of g.players) {
      const net = p.cashOut - p.buyIn;
      if (!biggestSingleWin || net > biggestSingleWin.net) {
        biggestSingleWin = { player: p.name, net, date: g.date, id: g.id };
      }
      if (!biggestSingleLoss || net < biggestSingleLoss.net) {
        biggestSingleLoss = { player: p.name, net, date: g.date, id: g.id };
      }
    }
  }

  const formatPence = (n: number) => formatCurrency(n, true);

  // Quarter champions + the year champion (derived from all games; a season
  // is only "champion" once it's over, otherwise "leader").
  const champions = yearChampions(allGames, year, new Date());

  const points = pointsYear(pointsNights.filter((n) => pointsNightDate(n).startsWith(`${year}-`)));

  const awardsNight = computeAwards(allGames, year, new Date());

  const table = [...aggs].sort((a, b) => b.netLifetime - a.netLifetime);
  const same = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100);
  const profileOf = (names: string[]) => `/profile/${profileSlug(names[0])}`;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const short = (n: number) => formatMoney(n, { short: true });
  const over = gameDateKey(new Date()) > `${year}-12-31`;

  // ---- Render -------------------------------------------------------------
  return (
    <main className="flex-1 overflow-x-hidden bg-[#070909] text-white md:min-h-0 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-[520px] pb-10">
        <header className="flex min-h-14 items-center gap-1 pl-1.5 pr-5">
          <BackLink fallbackHref="/" fallbackLabel="Home" arrow />
          <h1 className="text-[22px] font-bold leading-tight">{year} in poker</h1>
        </header>

        <div className="bg-[radial-gradient(ellipse_at_50%_38%,#0b4a29_0%,#070909_72%)] px-5 pb-5 pt-3 text-center">
          <div className="mx-auto w-[min(300px,80%)]">
            <YearChip words={String(year)} names={table.map((a) => a.name)} photos={photosOf(avatarMap)} />
          </div>
          <p className="mx-auto mt-4 max-w-[340px] text-balance text-[17px] font-semibold leading-snug">
            {plural(totalGames, "night")}, {plural(uniquePlayers, "player")} and {short(totalPot)} in the pots. Here&rsquo;s how it {over ? "went" : "is going"}.
          </p>
          <Link href={`/recap/${year}/story`} className="mt-4 inline-flex min-h-[52px] w-full max-w-[340px] items-center justify-center gap-2.5 rounded-full bg-[#7DFF62] text-[19px] font-bold text-[#070909]">
            <Play size={20} aria-hidden="true" />
            Play the story
          </Link>
        </div>

        <div className="px-5">
          <BigFacts
            facts={[
              ["In the pots", formatMoney(totalPot), `${formatMoney(totalPot / totalGames)} a night`],
              ["Nights", String(totalGames), points ? "for money" : `in ${year}`],
              ["Players", String(uniquePlayers), "took a seat"],
              ["Food bill", formatMoney(totalFood), `${formatMoney(totalFood / totalGames)} a night`],
            ]}
          />
          {points && (
            <BoardRow
              board="the-league"
              title={`${plural(points.nights, "points night")} for pride`}
              detail={`${nameList(points.best)} won ${points.wins === points.nights && points.nights > 1 ? "the lot" : points.wins}`}
              href="/leaderboards?category=the-league"
            />
          )}

          <AwardsNight heading={`${year} awards night`} awards={awardsNight.awards} avatarMap={avatarMap} share={<ShareAwardsButton year={year} version={posterVersion(JSON.stringify(awardsNight.awards))} />} />

          <section className="mt-8">
            <Heading>Players of the year</Heading>
            {moneyPrinter[0].netLifetime > 0 && (
              <BoardRow board="overall-leader" title={AWARDS["overall-leader"].title} detail={nameList(moneyPrinter.map((p) => p.name))} value={formatPence(moneyPrinter[0].netLifetime)} more="for the year" href={profileOf(moneyPrinter.map((p) => p.name))} />
            )}
            {biggestLoser[0].netLifetime < 0 && (
              <BoardRow board="the-tank" title="Biggest donor" detail={nameList(biggestLoser.map((p) => p.name))} value={formatPence(biggestLoser[0].netLifetime)} more="for the year" href={profileOf(biggestLoser.map((p) => p.name))} />
            )}
            <BoardRow board="the-grinder" title={AWARDS["the-grinder"].title} detail={nameList(ironStomach.map((p) => p.name))} value={plural(ironStomach[0].sessions, "night")} more="played" href={profileOf(ironStomach.map((p) => p.name))} />
            {foodie[0].food > 0 && (
              <BoardRow board="the-vacuum" title={AWARDS["the-vacuum"].title} detail={nameList(foodie.map((p) => p.name))} value={formatCurrency(foodie[0].food)} more="eaten" href={profileOf(foodie.map((p) => p.name))} />
            )}
          </section>

          <SeasonChampions year={champions.year} quarters={champions.quarters} avatarMap={avatarMap} />

          <section className="mt-8">
            <Heading>One night only</Heading>
            {biggestSingleWin && biggestSingleWin.net > 0 && (
              <BoardRow board="the-jackpot" title="Best night" detail={`${biggestSingleWin.player}, ${biggestSingleWin.date}`} value={formatPence(biggestSingleWin.net)} href={`/games/history/${biggestSingleWin.id}`} />
            )}
            {biggestSingleLoss && biggestSingleLoss.net < 0 && (
              <BoardRow board="the-cursed" title="Worst night" detail={`${biggestSingleLoss.player}, ${biggestSingleLoss.date}`} value={formatPence(biggestSingleLoss.net)} href={`/games/history/${biggestSingleLoss.id}`} />
            )}
            <BoardRow board="the-whale" title="Biggest pot" detail={biggestPotGame.date} value={formatCurrency(biggestPotGame.totalPot)} href={`/games/history/${biggestPotGame.id}`} />
          </section>

          <section className="mt-8">
            <Heading>{over ? "How it finished" : "How it stands"}</Heading>
            <ol>
              {table.map((a) => (
                <li key={a.name}>
                  <Link href={profileOf([a.name])} className="flex min-h-[66px] items-center gap-3 border-b border-white/[0.08] py-2 transition-colors hover:bg-white/[0.03]">
                    <span className="w-5 shrink-0 text-[15px] font-semibold text-[#C9C4B8]">{1 + table.filter((o) => o.netLifetime > a.netLifetime && !same(o.netLifetime, a.netLifetime)).length}</span>
                    <PlayerAvatar name={a.name} avatarUrl={avatarMap[a.name]} size={44} festiveHat="none" className="shrink-0 rounded-full" />
                    <RowWords title={a.name} detail={`${plural(a.sessions, "night")}${a.food > 0 ? `, ${formatCurrency(a.food)} food` : ""}`} />
                    <b className={`shrink-0 text-[19px] font-bold ${same(a.netLifetime, 0) ? "text-white" : a.netLifetime > 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{formatPence(a.netLifetime)}</b>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </main>
  );
}
