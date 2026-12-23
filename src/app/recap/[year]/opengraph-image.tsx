import { ImageResponse } from "next/og";
import {
  Avatar,
  DefaultCard,
  OG,
  OG_CONTENT_TYPE,
  OG_SIZE,
  OgFrame,
  StatTile,
  loadAvatars,
  money,
  netColor,
  ogOptions,
} from "@/lib/og";
import { aggregatePlayers, fetchAllGamesForOg, fetchPlayerRows, yearOfGame } from "@/lib/og-data";

// Link preview for /recap/<year>: the year's top winner plus headline stats.
export const alt = "Poker Tracker yearly recap";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ year: string }> }) {
  const { year: yearParam } = await params;
  const year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : null;
  const all = year ? await fetchAllGamesForOg().catch(() => []) : [];
  const games = all.filter((g) => yearOfGame(g) === year);
  if (!year || games.length === 0) return new ImageResponse(<DefaultCard />, await ogOptions());

  const aggs = aggregatePlayers(games).sort((a, b) => b.net - a.net);
  const top = aggs[0];
  const podium = aggs.slice(1, 3);
  const totalPot = games.reduce((s, g) => s + (g.totalPot || 0), 0);
  let bestNight = { name: "", net: -Infinity };
  for (const g of games) {
    for (const p of g.players) {
      const net = p.cashOut - p.buyIn;
      if (net > bestNight.net) bestNight = { name: p.name, net };
    }
  }

  const avatars = await loadAvatars(await fetchPlayerRows(), [top.name, ...podium.map((p) => p.name)]);

  return new ImageResponse(
    (
      <OgFrame eyebrow={`${year} Recap`}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
            <Avatar name={top.name} src={avatars[top.name]} size={190} ring={OG.neon} />
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ display: "flex", fontSize: 26, fontWeight: 800, color: OG.gold, letterSpacing: 3, textTransform: "uppercase" }}>
                {year}&apos;s top winner
              </div>
              <div style={{ display: "flex", fontSize: 84, fontWeight: 800, letterSpacing: -3, lineHeight: 1.05 }}>
                {top.name}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
                <div style={{ display: "flex", fontSize: 72, fontWeight: 800, color: netColor(top.net), letterSpacing: -2 }}>
                  {money(top.net, true)}
                </div>
                <div style={{ display: "flex", fontSize: 28, color: OG.muted }}>over {top.games} nights</div>
              </div>
            </div>
            {podium.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {podium.map((p, i) => (
                  <div
                    key={p.name}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      padding: "10px 18px",
                      borderRadius: 18,
                      background: OG.glass,
                      border: `2px solid ${OG.border}`,
                    }}
                  >
                    <div style={{ display: "flex", fontSize: 24, fontWeight: 800, color: OG.faint }}>{i + 2}</div>
                    <Avatar name={p.name} src={avatars[p.name]} size={48} />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <div style={{ display: "flex", fontSize: 24, fontWeight: 800 }}>{p.name}</div>
                      <div style={{ display: "flex", fontSize: 24, fontWeight: 800, color: netColor(p.net) }}>
                        {money(p.net, true)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div style={{ display: "flex", gap: 20, marginTop: "auto" }}>
            <StatTile label="Nights" value={String(games.length)} />
            <StatTile label="Total pot" value={money(totalPot)} color={OG.cyan} />
            <StatTile label="Players" value={String(aggs.length)} />
            <StatTile label="Best night" value={money(bestNight.net, true)} color={OG.neon} />
          </div>
        </div>
      </OgFrame>
    ),
    await ogOptions(),
  );
}
