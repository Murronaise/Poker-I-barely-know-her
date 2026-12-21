import { ImageResponse } from "next/og";
import { Avatar, DefaultCard, OG, OgFrame, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg, fetchPlayerRows } from "@/lib/og-data";
import { gamesInYear, yearStandings, type YearStanding } from "@/lib/awards";
import { formatCurrency } from "@/lib/format";

// Shareable podium card: GET /api/share/podium/<year>. 1080x1350 (4:5).
// Public on purpose: it only shows what the public recap page shows.
export const dynamic = "force-dynamic";

const SIZE = { width: 1080, height: 1350 };
const COLUMN_WIDTH = 300;

const PLACES = [
  { color: "#FFC400", avatar: 250, block: 550 },
  { color: "#C8D0DC", avatar: 190, block: 410 },
  { color: "#E08A4F", avatar: 190, block: 310 },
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
            fontSize: 46,
            fontWeight: 800,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {standing.name}
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 40, fontWeight: 800, color: netColor(standing.net), marginTop: 4 }}>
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
          fontWeight: 800,
          lineHeight: 1,
          color,
        }}
      >
        {place + 1}
      </div>
    </div>
  );
}

export async function GET(_req: Request, { params }: { params: Promise<{ year: string }> }) {
  const { year: yearParam } = await params;
  const base = await ogOptions();
  const year = /^\d{4}$/.test(yearParam) ? parseInt(yearParam, 10) : NaN;
  const notFound = () => new ImageResponse(<DefaultCard />, { ...base, ...SIZE, status: 404 });
  if (!Number.isFinite(year) || year < 2000 || year > 2100) return notFound();

  const games = await fetchAllGamesForOg().catch(() => null);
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

  const onTheTable = nights.reduce((sum, g) => sum + g.players.reduce((s, p) => s + (p.buyIn ?? 0), 0), 0);
  const top = standings.slice(0, 3);
  const avatars = await loadAvatars(await fetchPlayerRows(), top.map((s) => s.name));
  // Podium order, left to right: 2nd, 1st, 3rd (skipping places nobody holds).
  const order = [1, 0, 2].filter((i) => i < top.length);

  return new ImageResponse(
    (
      <OgFrame eyebrow={`${year} Podium`}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 84, fontWeight: 800, letterSpacing: -3, lineHeight: 1.1 }}>
            {year} in Poker
          </div>
          <div style={{ display: "flex", fontSize: 32, color: OG.muted, marginTop: 8 }}>
            {`${plural(nights.length, "night")} · ${plural(standings.length, "player")} · ${formatCurrency(onTheTable).replace(/\.00$/, "")} on the table`}
          </div>

          <div style={{ display: "flex", flex: 1, alignItems: "flex-end", justifyContent: "center", gap: 30 }}>
            {order.map((i) => (
              <Column key={top[i].name} standing={top[i]} place={i} avatar={avatars[top[i].name]} />
            ))}
          </div>
        </div>
      </OgFrame>
    ),
    { ...base, ...SIZE },
  );
}
