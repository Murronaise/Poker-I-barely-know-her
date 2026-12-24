import Link from "next/link";
import { notFound } from "next/navigation";
import { Crown, Play, Trophy } from "lucide-react";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatCurrency } from "@/lib/format";
import Picture from "@/components/Picture";
import StatTile from "@/components/StatTile";
import { nameList } from "@/lib/winner-words";
import { profileSlug } from "@/lib/registered-players";
import type { PictureName } from "@/lib/pictures";
import { pointsNightDate, pointsYear } from "@/lib/points-night";
import BackLink from "@/components/BackLink";
import SeasonChampions from "@/components/SeasonChampions";
import { yearChampions } from "@/lib/seasons";
import AwardsNight from "@/components/AwardsNight";
import { computeAwards } from "@/lib/awards";
import { AWARDS } from "@/lib/award-list";


// Public data from the shared cache (src/lib/shared-data.ts); keep equal to
// SAFETY_REVALIDATE_SECONDS. The cache itself is dropped on every edit.
export const revalidate = 300;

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
}: {
  params: Promise<{ year: string }>;
}) {
  const { year: yearParam } = await params;
  const year = parseYear(yearParam);
  if (!year) notFound();

  const { statGames: allGames, pointsNights, avatarMap } = await getSharedData(GROUP_ONE);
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

  // ---- Render -------------------------------------------------------------
  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-4xl mx-auto">
        <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-6" />

        {/* Title slide: the year, presented back */}
        <header className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl px-5 py-6 md:px-8 md:py-9 mb-4">
          <div aria-hidden className="pointer-events-none absolute -top-24 -left-16 w-72 h-72 rounded-full bg-[#39FF14]/20 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-28 -right-16 w-80 h-80 rounded-full bg-cyan-400/15 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute top-8 right-10 w-24 h-24 rounded-full bg-yellow-400/10 blur-2xl" />

          <div className="relative">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/30 border border-white/10">
              <Trophy className="text-yellow-400" size={14} />
              <span className="text-sm font-bold text-white/80">
                Your year at the table
              </span>
            </div>

            <h1 className="mt-4 font-black tracking-tighter">
              <span className="block text-[5.5rem] md:text-[9rem] leading-[0.82] bg-gradient-to-br from-white via-[#39FF14] to-cyan-400 bg-clip-text text-transparent drop-shadow-[0_0_30px_rgba(57,255,20,0.25)]">
                {year}
              </span>
              <span className="block text-3xl md:text-5xl leading-none mt-1 text-white">in poker</span>
            </h1>

            <p className="mt-4 text-[15px] md:text-base text-white/75 max-w-md">
              <span className="text-white font-bold">{totalGames}</span> night{totalGames === 1 ? "" : "s"},{" "}
              <span className="text-white font-bold">{uniquePlayers}</span> players and{" "}
              <span className="text-[#39FF14] font-bold">{formatCurrency(totalPot)}</span>{" "}of chips moved.
              Here&rsquo;s how it went.
            </p>

            <Link
              href={`/recap/${year}/story`}
              className="mt-5 inline-flex items-center gap-2.5 min-h-12 pl-5 pr-6 rounded-full bg-[#39FF14] text-[#0E1117] font-black text-base shadow-[0_0_20px_rgba(57,255,20,0.4)] hover:shadow-[0_0_30px_rgba(57,255,20,0.6)] transition-shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
            >
              <Play size={18} fill="currentColor" aria-hidden="true" />
              Play the story
            </Link>
          </div>
        </header>

        {/* By the numbers */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-3 mb-10">
          <StatTile label="Total pot" value={formatCurrency(totalPot)} caption={`${formatCurrency(totalPot / totalGames)} a night`} picture="safe" hue="cyan" />
          <StatTile label="Nights" value={String(totalGames)} caption={points ? "for money" : `in ${year}`} picture="lamp" hue="blue" />
          <StatTile label="Players" value={String(uniquePlayers)} caption="took a seat" picture="shades" hue="violet" />
          <StatTile label="Food bill" value={formatCurrency(totalFood)} caption={`${formatCurrency(totalFood / totalGames)} a night`} picture="pizza" hue="pink" />
          {points && (
            <Link
              href="/leaderboards?category=the-league"
              className="group relative col-span-2 flex items-center gap-3 overflow-hidden rounded-2xl border border-[#a78bfa]/30 bg-[linear-gradient(135deg,rgba(167,139,250,0.16),rgba(167,139,250,0.03)_60%,rgba(0,0,0,0.2))] py-3 pl-4 pr-3 transition-[border-color,box-shadow] hover:border-[#a78bfa]/60 hover:shadow-[0_0_20px_rgba(167,139,250,0.25)] md:col-span-4"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-[#c4b5fd]">Points nights</span>
                <span className="block text-lg font-black leading-tight">
                  {points.nights} {points.nights === 1 ? "night" : "nights"} for pride
                </span>
                <span className="block text-sm text-white/70">
                  {nameList(points.best)} won {points.wins === points.nights && points.nights > 1 ? "the lot" : points.wins}
                </span>
              </span>
              <span className="relative block h-16 w-16 shrink-0">
                <Picture name="league" className="absolute inset-0 h-full w-full object-contain" />
              </span>
            </Link>
          )}
        </div>

        <AwardsNight year={year} awards={awardsNight.awards} avatarMap={avatarMap} />

        {/* Player-of-the-year style cards */}
        <ChapterHeading title="Players of the year" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-10">
          {moneyPrinter[0].netLifetime > 0 && (
            <RecapCard
              title={AWARDS["overall-leader"].title}
              value={formatPence(moneyPrinter[0].netLifetime)}
              caption="net for the year"
              names={moneyPrinter.map((p) => p.name)}
              avatarMap={avatarMap}
              tone="green"
              picture="printer"
            />
          )}
          {biggestLoser[0].netLifetime < 0 && (
            <RecapCard
              title="Biggest donor"
              value={formatPence(biggestLoser[0].netLifetime)}
              caption="net for the year"
              names={biggestLoser.map((p) => p.name)}
              avatarMap={avatarMap}
              tone="red"
              picture="fishtank"
            />
          )}
          <RecapCard
            title={AWARDS["the-grinder"].title}
            value={String(ironStomach[0].sessions)}
            caption={`night${ironStomach[0].sessions === 1 ? "" : "s"} played`}
            names={ironStomach.map((p) => p.name)}
            avatarMap={avatarMap}
            tone="blue"
            picture="chair"
          />
          {foodie[0].food > 0 && (
            <RecapCard
              title={AWARDS["the-vacuum"].title}
              value={formatCurrency(foodie[0].food)}
              caption="eaten"
              names={foodie.map((p) => p.name)}
              avatarMap={avatarMap}
              tone="orange"
              picture="fryer"
            />
          )}
        </div>

        <SeasonChampions
          year={champions.year}
          quarters={champions.quarters}
          avatarMap={avatarMap}
        />

        {/* Single-night peaks */}
        <ChapterHeading title="One night only" />
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3 mb-10">
          {biggestSingleWin && biggestSingleWin.net > 0 && (
            <StatTile
              label="Best night"
              value={formatPence(biggestSingleWin.net)}
              caption={`${biggestSingleWin.player}, ${biggestSingleWin.date}`}
              picture="horseshoe"
              hue="green"
              href={`/games/history/${biggestSingleWin.id}`}
            />
          )}
          {biggestSingleLoss && biggestSingleLoss.net < 0 && (
            <StatTile
              label="Worst night"
              value={formatPence(biggestSingleLoss.net)}
              caption={`${biggestSingleLoss.player}, ${biggestSingleLoss.date}`}
              picture="beetroot"
              hue="slate"
              href={`/games/history/${biggestSingleLoss.id}`}
            />
          )}
          <div className="max-md:col-span-2">
            <StatTile
              label="Biggest pot"
              value={formatCurrency(biggestPotGame.totalPot)}
              caption={biggestPotGame.date}
              picture="summit"
              hue="orange"
              href={`/games/history/${biggestPotGame.id}`}
            />
          </div>
        </div>

        {/* Full table — all players, sorted by net for the year. Kept as a
            plain list for scannability; only the podium gets a tint. */}
        <ChapterHeading title="How it finished" />
        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mb-8">
          <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_4.75rem] min-[360px]:grid-cols-[1.75rem_minmax(0,1fr)_3.5rem_4.75rem] sm:grid-cols-12 gap-2 sm:gap-3 px-4 py-2 border-b border-white/10 text-xs font-black text-white/50">
            <div className="sm:col-span-1 text-center">#</div>
            <div className="sm:col-span-5">Player</div>
            <div className="hidden min-[360px]:block sm:col-span-2 text-right">Nights</div>
            <div className="hidden sm:block col-span-1 text-right">Food</div>
            <div className="sm:col-span-3 text-right">Net</div>
          </div>
          <div className="divide-y divide-white/5">
            {[...aggs]
              .sort((a, b) => b.netLifetime - a.netLifetime)
              .map((a, i) => {
              const podium = i < 3;
              const rankTone =
                i === 0
                  ? "bg-yellow-400/15 border-yellow-400/50 text-yellow-400"
                  : i === 1
                    ? "bg-white/10 border-white/30 text-white/80"
                    : i === 2
                      ? "bg-orange-400/10 border-orange-400/40 text-orange-300"
                      : "border-transparent text-white/55";
              return (
                <Link
                  key={a.name}
                  href={`/profile/${encodeURIComponent(a.name.toLowerCase().replace(/ /g, "-"))}`}
                  className={`relative grid grid-cols-[1.75rem_minmax(0,1fr)_4.75rem] min-[360px]:grid-cols-[1.75rem_minmax(0,1fr)_3.5rem_4.75rem] sm:grid-cols-12 gap-2 sm:gap-3 px-4 py-3 items-center hover:bg-white/5 transition-colors focus:outline-none focus-visible:bg-white/10 ${
                    i === 0 ? "bg-gradient-to-r from-yellow-400/10 to-transparent" : ""
                  }`}
                >
                  {i === 0 && (
                    <span aria-hidden className="absolute left-0 top-0 bottom-0 w-[3px] bg-yellow-400 shadow-[0_0_12px_rgba(250,204,21,0.6)]" />
                  )}
                  <div className="sm:col-span-1 flex justify-center">
                    <span
                      className={`shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full text-xs font-black tabular-nums ${podium ? "border" : ""} ${rankTone}`}
                    >
                      {i === 0 ? <Crown size={13} className="text-yellow-400" aria-label="1st" /> : i + 1}
                    </span>
                  </div>
                  <div className="sm:col-span-5 flex items-center gap-2 sm:gap-3 min-w-0">
                    <PlayerAvatar
                      name={a.name}
                      avatarUrl={avatarMap[a.name]}
                      size={36}
                      className={`rounded-full border shrink-0 ${i === 0 ? "border-yellow-400/60" : "border-white/10"}`}
                    />
                    <span className="min-w-0">
                      <span className="block font-bold text-sm md:text-base truncate">{a.name}</span>
                      {/* No room for a Nights column on the narrowest phones. */}
                      <span className="block min-[360px]:hidden text-xs text-white/55 tabular-nums">
                        {a.sessions} night{a.sessions === 1 ? "" : "s"}
                      </span>
                    </span>
                  </div>
                  <div className="hidden min-[360px]:block sm:col-span-2 text-right text-xs text-white/55 tabular-nums">
                    {a.sessions}
                  </div>
                  <div className="hidden sm:block col-span-1 text-right text-xs text-orange-400/70 tabular-nums">
                    {formatCurrency(a.food)}
                  </div>
                  <div
                    className={`sm:col-span-3 text-right font-black text-base tabular-nums whitespace-nowrap ${
                      a.netLifetime >= 0 ? "text-[#39FF14]" : "text-red-400"
                    }`}
                  >
                    {formatPence(a.netLifetime)}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <p className="text-center text-base font-black text-white/70 pb-4">
          That&rsquo;s a wrap on {year}
        </p>
      </div>
    </main>
  );
}

function ChapterHeading({ title }: { title: string }) {
  return <h2 className="mb-3 text-xl md:text-3xl font-black tracking-tight leading-none">{title}</h2>;
}

const RECAP_TONES = {
  green: { text: "text-[#39FF14]", border: "border-[#39FF14]/40", grad: "from-[#39FF14]/20 to-cyan-400/5", glow: "hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]" },
  red: { text: "text-red-400", border: "border-red-400/40", grad: "from-red-500/20 to-orange-400/5", glow: "hover:shadow-[0_0_20px_rgba(248,113,113,0.35)]" },
  blue: { text: "text-blue-400", border: "border-blue-400/40", grad: "from-blue-500/20 to-cyan-400/5", glow: "hover:shadow-[0_0_20px_rgba(96,165,250,0.35)]" },
  orange: { text: "text-orange-400", border: "border-orange-400/40", grad: "from-orange-500/20 to-yellow-400/5", glow: "hover:shadow-[0_0_20px_rgba(251,146,60,0.35)]" },
} as const;

const profileOf = (name: string) => `/profile/${profileSlug(name)}`;

function RecapCard({
  title, value, caption, names, avatarMap, tone, picture,
}: {
  title: string;
  value: string;
  caption: string;
  /** More than one when they're level. */
  names: string[];
  avatarMap: Record<string, string>;
  tone: keyof typeof RECAP_TONES;
  picture: PictureName;
}) {
  const t = RECAP_TONES[tone];
  const tied = names.length > 1;
  const look = `group relative overflow-hidden rounded-3xl border bg-gradient-to-br ${t.grad} ${t.border} bg-white/5 backdrop-blur-xl p-4 md:p-5 flex flex-col transition-all hover:-translate-y-0.5 ${t.glow} focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40`;
  const inside = (
    <>
      <span className="pointer-events-none absolute right-2 top-3 block h-24 w-24 md:h-28 md:w-28">
        <Picture name={picture} className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]" />
      </span>
      <p className={`relative text-base font-black truncate ${t.text}`}>{title}</p>
      <p className={`relative mt-3 text-4xl md:text-5xl font-black tabular-nums leading-none tracking-tight break-words ${t.text}`}>
        {value}
      </p>
      <p className="text-sm text-white/65 mt-1.5">{caption}</p>
      <div className="mt-4 pt-3 border-t border-white/10 flex items-center gap-3 min-w-0">
        <div className="flex shrink-0 -space-x-3">
          {names.slice(0, 3).map((name) => {
            const face = (
              <PlayerAvatar name={name} avatarUrl={avatarMap[name]} size={44} className={`rounded-full border-2 ${t.border}`} />
            );
            return tied ? <Link key={name} href={profileOf(name)}>{face}</Link> : <span key={name}>{face}</span>;
          })}
        </div>
        <p className={tied ? "text-base font-black leading-tight text-white" : "truncate text-lg font-black text-white md:text-xl"}>{nameList(names)}</p>
      </div>
    </>
  );
  return tied ? <div className={look}>{inside}</div> : <Link href={profileOf(names[0])} className={look}>{inside}</Link>;
}
