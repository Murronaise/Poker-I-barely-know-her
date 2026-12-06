import { ImageResponse } from "next/og";
import {
  Avatar,
  OG,
  OG_CONTENT_TYPE,
  OG_SIZE,
  OgFrame,
  StatTile,
  DefaultCard,
  loadAvatars,
  money,
  netColor,
  ogOptions,
} from "@/lib/og";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";


// Link preview for a finished game: date, winner + profit, top 3, everyone's
// avatars and the pot.
export const alt = "Poker Tracker game results";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

const MAX_FACES = 10;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await fetchGameForOg(id).catch(() => null);
  if (!game || game.players.length === 0) return new ImageResponse(<DefaultCard />, await ogOptions());

  const ranked = [...game.players]
    .map((p) => ({ name: p.name, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);
  const winner = ranked[0];
  const top3 = ranked.slice(0, 3);
  const faces = ranked.slice(0, MAX_FACES);
  const pot = game.totalPot || game.players.reduce((s, p) => s + p.buyIn, 0);

  const avatars = await loadAvatars(await fetchPlayerRows(), faces.map((p) => p.name));
  const date = formatGameDate(game.date, { weekday: true }) || game.date;

  return new ImageResponse(
    (
      <OgFrame eyebrow="Game result">
        <div style={{ display: "flex", flex: 1, gap: 36 }}>
          {/* Winner */}
          <div
            style={{
              width: 400,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 32,
              background: "linear-gradient(160deg, rgba(57,255,20,0.16), rgba(255,255,255,0.03))",
              border: "2px solid rgba(57,255,20,0.4)",
              boxShadow: "0 0 40px rgba(57,255,20,0.25)",
              padding: 24,
            }}
          >
            <div style={{ display: "flex", fontSize: 22, color: OG.gold, fontWeight: 800, letterSpacing: 3, textTransform: "uppercase" }}>
              Winner
            </div>
            <div style={{ display: "flex", marginTop: 16 }}>
              <Avatar name={winner.name} src={avatars[winner.name]} size={150} ring={OG.neon} />
            </div>
            <div style={{ display: "flex", fontSize: 46, fontWeight: 800, marginTop: 16, letterSpacing: -1 }}>
              {winner.name}
            </div>
            <div style={{ display: "flex", fontSize: 64, fontWeight: 800, color: netColor(winner.net), letterSpacing: -2 }}>
              {money(winner.net, true)}
            </div>
          </div>

          {/* Right column */}
          <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 52, fontWeight: 800, letterSpacing: -1.5, lineHeight: 1.1, flexShrink: 0 }}>{date}</div>
            <div style={{ display: "flex", fontSize: 26, color: OG.muted, marginTop: 8, flexShrink: 0 }}>
              {[game.location, `${game.players.length} players`, game.duration].filter(Boolean).join(" · ")}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 16, flexShrink: 0 }}>
              {top3.map((p, i) => (
                <div
                  key={p.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    padding: "5px 18px",
                    borderRadius: 18,
                    background: OG.glass,
                    border: `2px solid ${OG.border}`,
                  }}
                >
                  <div style={{ display: "flex", width: 34, fontSize: 28, fontWeight: 800, color: OG.faint }}>{i + 1}</div>
                  <Avatar name={p.name} src={avatars[p.name]} size={44} />
                  <div style={{ display: "flex", flex: 1, fontSize: 30, fontWeight: 800 }}>{p.name}</div>
                  <div style={{ display: "flex", fontSize: 32, fontWeight: 800, color: netColor(p.net) }}>
                    {money(p.net, true)}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 20, marginTop: "auto" }}>
              <div style={{ display: "flex", alignItems: "center" }}>
                {faces.map((p, i) => (
                  <div key={p.name} style={{ display: "flex", marginLeft: i === 0 ? 0 : -14 }}>
                    <Avatar name={p.name} src={avatars[p.name]} size={56} ring={OG.bg} />
                  </div>
                ))}
                {ranked.length > MAX_FACES ? (
                  <div style={{ display: "flex", marginLeft: 10, fontSize: 24, color: OG.muted }}>
                    +{ranked.length - MAX_FACES}
                  </div>
                ) : null}
              </div>
              <div style={{ display: "flex", flex: 1 }} />
              <div style={{ display: "flex", width: 220 }}>
                <StatTile label="Pot" value={money(pot)} color={OG.cyan} />
              </div>
            </div>
          </div>
        </div>
      </OgFrame>
    ),
    await ogOptions(),
  );
}
