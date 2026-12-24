import { ImageResponse } from "next/og";
import { DefaultCard, TALL_SIZE, WINNER_PX, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { groupPicture } from "@/lib/groups/pictures";
import { fetchAllGamesForOg, fetchPlayerRows } from "@/lib/og-data";
import { gamesInYear, yearStandings, type YearStanding } from "@/lib/awards";
import { formatMoney } from "@/lib/money";
import { fit, loadPosterFonts } from "@/lib/poll-poster-ui";
import { Face, GOLD, SendPage, Thing, Title, Words, brief, sendArt } from "@/lib/send-picture";

// Shareable podium card: GET /api/share/podium/<year>. 1080x1350 (4:5).
// Public on purpose: it only shows what the public recap page shows.
export const dynamic = "force-dynamic";

/** Gold, silver and bronze: where each stack of chips is in the scene. */
const PLACES = [
  { ring: "#f5b301", x: 524, top: 799, face: 310 },
  { ring: "#cbd5e1", x: 191, top: 929, face: 240 },
  { ring: "#d97b45", x: 861, top: 968, face: 240 },
];
const PLATE = { w: 276, h: 124 };

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const GET = groupPicture(async (sb, _req, { params }: { params: Promise<{ year: string }> }) => {
  const { year: yearParam } = await params;
  const base = await ogOptions();
  const year = /^\d{4}$/.test(yearParam) ? parseInt(yearParam, 10) : NaN;
  const notFound = () => new ImageResponse(<DefaultCard tall />, { ...base, ...TALL_SIZE, status: 404 });
  if (!Number.isFinite(year) || year < 2000 || year > 2100) return notFound();

  const games = await fetchAllGamesForOg(sb).catch(() => null);
  if (!games) return notFound();
  let standings: YearStanding[];
  let nights;
  try {
    standings = yearStandings(games, year);
    nights = gamesInYear(games, year);
  } catch {
    return notFound();
  }
  if (standings.length === 0) return notFound();

  const onTheTable = nights.reduce((sum, g) => sum + (g.totalPot || 0), 0);
  const top = standings.slice(0, 3);
  const [fonts, avatars, scene, crown] = await Promise.all([
    loadPosterFonts(),
    fetchPlayerRows(sb).then((people) => loadAvatars(people, top.map((s) => s.name), WINNER_PX)),
    sendArt("podium"),
    sendArt("crown"),
  ]);
  const plates = top.map((_, i) => (
    <rect key={i} x={PLACES[i].x - PLATE.w / 2} y={PLACES[i].top + 58} width={PLATE.w} height={PLATE.h} rx="22" fill="#07090d" fillOpacity="0.9" stroke={PLACES[i].ring} strokeWidth="2" />
  ));

  return new ImageResponse(
    (
      <SendPage scene={scene} right={plural(nights.length, "night")} drawing={plates}>
        <Title words={[String(year), "podium"]} size={164} top={132} color={GOLD} />
        <Words size={42} top={304} weight={600} color="rgba(255,255,255,0.85)">
          {`${plural(standings.length, "player")}, ${formatMoney(onTheTable, { short: true })} on the table`}
        </Words>
        {top.map((s, i) => {
          const { ring, x, top: y, face } = PLACES[i];
          return <Face key={s.name} name={s.name} src={avatars[s.name]} size={face} ring={ring} left={x - face / 2} top={y - face + 22} />;
        })}
        <Thing art={crown} left={300} top={398} w={240} />
        {top.map((s, i) => (
          <Words key={s.name} left={PLACES[i].x - 126} w={252} top={PLACES[i].top + 66} h={54} size={fit(brief(s.name), 252, 42, 0.62)}>{brief(s.name)}</Words>
        ))}
        {top.map((s, i) => (
          <Words key={s.name} left={PLACES[i].x - 126} w={252} top={PLACES[i].top + 118} h={50} size={fit(money(s.net, true), 252, 40, 0.62)} color={netColor(s.net)}>{money(s.net, true)}</Words>
        ))}
      </SendPage>
    ),
    { ...base, ...TALL_SIZE, ...(fonts.length ? { fonts } : {}) },
  );
});
