import { ImageResponse } from "next/og";
import { groupPicture } from "@/lib/groups/pictures";
import { Avatar, DefaultCard, OgFrame, TALL_SIZE, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg, fetchPlayerRows } from "@/lib/og-data";
import { gamesInYear, yearStandings, type YearStanding } from "@/lib/awards";
import { formatMoney } from "@/lib/money";
import { Headline, fit } from "@/lib/poll-poster-ui";

// Shareable podium card: GET /api/share/podium/<year>. 1080x1350 (4:5).
// Public on purpose: it only shows what the public recap page shows.
export const dynamic = "force-dynamic";

const COLUMN_WIDTH = 296;

const PLACES = [
  { color: "#FFC400", avatar: 240, block: 385 },
  { color: "#C8D0DC", avatar: 190, block: 285 },
  { color: "#E08A4F", avatar: 190, block: 205 },
];

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function Column({ standing, place, avatar }: { standing: YearStanding; place: number; avatar: string | null | undefined }) {
  const { color, avatar: size, block } = PLACES[place];
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: COLUMN_WIDTH }}>
      <Avatar name={standing.name} src={avatar} size={size} ring={color} />
      <div style={{ display: "flex", justifyContent: "center", width: COLUMN_WIDTH, marginTop: 18 }}>
        <div
          style={{
            display: "block",
            maxWidth: COLUMN_WIDTH,
            fontSize: fit(standing.name, COLUMN_WIDTH, 50),
            fontWeight: 900,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {standing.name}
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 44, fontWeight: 900, letterSpacing: -1.5, color: netColor(standing.net), marginTop: 4 }}>
        {money(standing.net, true)}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          width: COLUMN_WIDTH,
          height: block,
          marginTop: 22,
          paddingTop: 26,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderTop: `6px solid ${color}`,
          backgroundImage: `linear-gradient(180deg, ${color}73, ${color}00)`,
          fontSize: place === 0 ? 170 : 130,
          fontWeight: 900,
          lineHeight: 1,
          color,
        }}
      >
        {place + 1}
      </div>
    </div>
  );
}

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
  const avatars = await loadAvatars(await fetchPlayerRows(sb), top.map((s) => s.name));
  // Podium order, left to right: 2nd, 1st, 3rd (skipping places nobody holds).
  const order = [1, 0, 2].filter((i) => i < top.length);

  return new ImageResponse(
    (
      <OgFrame eyebrow={plural(nights.length, "night")} tall>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <Headline size={138} align="flex-start" top={String(year)} bottom="PODIUM" />
          <div style={{ display: "flex", fontSize: 34, color: "rgba(250,250,250,0.75)", marginTop: 28 }}>
            {`${plural(standings.length, "player")}, ${formatMoney(onTheTable, { short: true })} on the table`}
          </div>

          <div style={{ display: "flex", flex: 1, alignItems: "flex-end", justifyContent: "center", gap: 30 }}>
            {order.map((i) => (
              <Column key={top[i].name} standing={top[i]} place={i} avatar={avatars[top[i].name]} />
            ))}
          </div>
        </div>
      </OgFrame>
    ),
    { ...base, ...TALL_SIZE },
  );
});
