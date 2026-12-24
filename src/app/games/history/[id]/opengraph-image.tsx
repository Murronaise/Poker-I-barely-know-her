import { ImageResponse } from "next/og";
import {
  Avatar,
  OG,
  OG_CONTENT_TYPE,
  OG_SIZE,
  OgFrame,
  DefaultCard,
  loadAvatars,
  money,
  netColor,
  ogOptions,
} from "@/lib/og";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { fit } from "@/lib/poll-poster-ui";


// Link preview for a finished game: who won, who came next, and the pot.
export const alt = "Poker Tracker game results";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

/** Everyone after the winner, who has a card of their own. */
const MAX_ROWS = 4;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await fetchGameForOg(id).catch(() => null);
  if (!game || game.players.length === 0) return new ImageResponse(<DefaultCard />, await ogOptions());

  const ranked = [...game.players]
    .map((p) => ({ name: p.name, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);
  const winner = ranked[0];
  // With one too many, the last row says how many more there are.
  const rest = ranked.slice(1, ranked.length - 1 > MAX_ROWS ? MAX_ROWS : MAX_ROWS + 1);
  const more = ranked.length - 1 - rest.length;
  const pot = game.totalPot || game.players.reduce((s, p) => s + p.buyIn, 0);

  const avatars = await loadAvatars(await fetchPlayerRows(), [winner, ...rest].map((p) => p.name));
  const date = formatGameDate(game.date, { weekday: true }) || game.date;

  return new ImageResponse(
    (
      <OgFrame eyebrow="Game result">
        <div style={{ display: "flex", flex: 1, gap: 34 }}>
          <div
            style={{
              width: 390,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 32,
              background: "linear-gradient(165deg, rgba(57,255,20,0.26) 0%, rgba(57,255,20,0.06) 60%, rgba(255,255,255,0.03) 100%)",
              border: "2px solid rgba(57,255,20,0.6)",
            }}
          >
            <svg width={56} height={44} viewBox="1 5 22 15" fill={OG.neon}>
              <path d="M2 7l5 4 5-7 5 7 5-4-2 12H4L2 7z" />
            </svg>
            <div style={{ display: "flex", marginTop: 8 }}>
              <Avatar name={winner.name} src={avatars[winner.name]} size={176} ring={OG.neon} />
            </div>
            <div style={{ display: "flex", fontSize: fit(winner.name, 350, 50), fontWeight: 900, marginTop: 12, letterSpacing: -1 }}>
              {winner.name}
            </div>
            <div style={{ display: "flex", fontSize: 66, fontWeight: 900, color: netColor(winner.net), letterSpacing: -2.5, lineHeight: 1.1 }}>
              {money(winner.net, true)}
            </div>
          </div>

          <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 58, fontWeight: 900, letterSpacing: -2, lineHeight: 1.1 }}>{date}</div>
            <div style={{ display: "flex", fontSize: 28, color: "rgba(250,250,250,0.75)", marginTop: 6 }}>
              {`${ranked.length} ${ranked.length === 1 ? "player" : "players"}, ${formatMoney(pot, { short: true })} in the pot`}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: "auto" }}>
              {rest.map((p, i) => (
                <div
                  key={p.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 16,
                    height: 72,
                    padding: "0 24px 0 20px",
                    borderRadius: 22,
                    background: OG.glass,
                    border: `2px solid ${OG.border}`,
                  }}
                >
                  <div style={{ display: "flex", width: 26, fontSize: 28, fontWeight: 800, color: OG.muted }}>{i + 2}</div>
                  <Avatar name={p.name} src={avatars[p.name]} size={50} />
                  <div style={{ display: "flex", flex: 1, fontSize: fit(p.name, 280, 33), fontWeight: 800 }}>{p.name}</div>
                  <div style={{ display: "flex", fontSize: 35, fontWeight: 900, letterSpacing: -1, color: netColor(p.net) }}>
                    {money(p.net, true)}
                  </div>
                </div>
              ))}
              {more > 0 ? (
                <div style={{ display: "flex", height: 72, alignItems: "center", paddingLeft: 22, fontSize: 28, fontWeight: 800, color: "rgba(250,250,250,0.7)" }}>
                  and {more} more
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </OgFrame>
    ),
    await ogOptions(),
  );
}
