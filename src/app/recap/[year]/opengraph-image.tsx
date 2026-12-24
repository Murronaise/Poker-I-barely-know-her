import { ImageResponse } from "next/og";
import {
  Avatar,
  DefaultCard,
  OG,
  OG_CONTENT_TYPE,
  OG_SIZE,
  OgFrame,
  StatTiles,
  loadAvatars,
  money,
  netColor,
  ogOptions,
} from "@/lib/og";
import { formatMoney } from "@/lib/money";
import { fit } from "@/lib/poll-poster-ui";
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
  const bestNight = Math.max(...games.flatMap((g) => g.players.map((p) => p.cashOut - p.buyIn)));

  const avatars = await loadAvatars(await fetchPlayerRows(), [top.name, ...podium.map((p) => p.name)]);

  return new ImageResponse(
    (
      <OgFrame eyebrow={`${year} Recap`}>
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 36 }}>
            <Avatar name={top.name} src={avatars[top.name]} size={226} ring={OG.neon} />
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: OG.gold }}>{year}&apos;s biggest winner</div>
              <div style={{ display: "flex", fontSize: fit(top.name, 520, 92), fontWeight: 900, letterSpacing: -3, lineHeight: 1.08 }}>{top.name}</div>
              <div style={{ display: "flex", fontSize: 80, fontWeight: 900, color: netColor(top.net), letterSpacing: -3, lineHeight: 1.08 }}>
                {money(top.net, true)}
              </div>
            </div>
            {podium.length ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, width: 300 }}>
                {podium.map((p, i) => (
                  <div
                    key={p.name}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      height: 104,
                      padding: "0 18px",
                      borderRadius: 24,
                      background: OG.glass,
                      border: `2px solid ${OG.border}`,
                    }}
                  >
                    <div style={{ display: "flex", fontSize: 28, fontWeight: 800, color: OG.muted }}>{i + 2}</div>
                    <Avatar name={p.name} src={avatars[p.name]} size={64} />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      <div style={{ display: "flex", fontSize: fit(p.name, 160, 28), fontWeight: 800 }}>{p.name}</div>
                      <div style={{ display: "flex", fontSize: 30, fontWeight: 900, letterSpacing: -1, color: netColor(p.net) }}>{money(p.net, true)}</div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
          <StatTiles
            tiles={[
              { label: games.length === 1 ? "Night" : "Nights", value: String(games.length) },
              { label: "Players", value: String(aggs.length) },
              { label: "In the pots", value: formatMoney(totalPot, { short: true }), color: OG.cyan },
              { label: "Best night", value: money(bestNight, true), color: OG.neon },
            ]}
          />
        </div>
      </OgFrame>
    ),
    await ogOptions(),
  );
}
