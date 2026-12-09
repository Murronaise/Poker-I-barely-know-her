import { ImageResponse } from "next/og";
import { Avatar, DefaultCard, OG, OgFrame, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";

// Shareable results card for a finished game: GET /api/share/game/<id>.
//
// 1080x1350 (4:5 portrait): WhatsApp / iMessage show portrait images nearly
// full-width on a phone, and the extra height fits a full table of players
// (a 1200x630 landscape card only has room for the top 3).
//
// Public on purpose: /games/history/[id] and its link-preview image are
// readable without logging in, and this card only shows what that preview
// and page already show (date, venue, nets, pot). Food and settlement
// details are left off. Data comes from the same anon-client loader.
export const dynamic = "force-dynamic";

const SIZE = { width: 1080, height: 1350 };
const MAX_ROWS = 14;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = await ogOptions();
  const game = await fetchGameForOg(id).catch(() => null);
  if (!game || game.players.length === 0) {
    return new ImageResponse(<DefaultCard />, { ...base, ...SIZE, status: 404 });
  }

  const ranked = game.players
    .map((p) => ({ name: p.name, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);
  const shown = ranked.slice(0, MAX_ROWS);
  const hidden = ranked.length - shown.length;
  const pot = game.totalPot || game.players.reduce((s, p) => s + p.buyIn, 0);
  const avatars = await loadAvatars(await fetchPlayerRows(), shown.map((p) => p.name));
  const date = formatGameDate(game.date, { weekday: true }) || game.date;
  const rowH = Math.min(92, Math.floor(760 / (shown.length + (hidden ? 1 : 0))));
  const av = Math.round(rowH * 0.64);
  const fs = Math.round(rowH * 0.4);

  return new ImageResponse(
    (
      <OgFrame eyebrow="Game result">
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 800, letterSpacing: -2, lineHeight: 1.1 }}>{date}</div>
          <div style={{ display: "flex", fontSize: 30, color: OG.muted, marginTop: 10 }}>
            {[game.location, `${game.players.length} players`, game.duration].filter(Boolean).join(" · ")}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 36 }}>
            {shown.map((p, i) => {
              const win = i === 0;
              return (
                <div
                  key={`${p.name}-${i}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 18,
                    height: rowH,
                    padding: "0 24px",
                    borderRadius: 22,
                    background: win ? "linear-gradient(90deg, rgba(57,255,20,0.18), rgba(255,255,255,0.04))" : OG.glass,
                    border: win ? "2px solid rgba(57,255,20,0.5)" : `2px solid ${OG.border}`,
                  }}
                >
                  <div style={{ display: "flex", width: 44, alignItems: "center", justifyContent: "center", fontSize: fs, fontWeight: 800, color: win ? OG.gold : OG.faint }}>
                    {win ? (
                      <svg width={fs + 6} height={fs + 6} viewBox="0 0 24 24" fill={OG.gold}>
                        <path d="M2 7l5 4 5-7 5 7 5-4-2 12H4L2 7z" />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </div>
                  <Avatar name={p.name} src={avatars[p.name]} size={av} ring={win ? OG.neon : OG.border} />
                  <div style={{ display: "flex", flex: 1, fontSize: fs, fontWeight: 800 }}>{p.name}</div>
                  <div style={{ display: "flex", fontSize: fs + 4, fontWeight: 800, color: netColor(p.net) }}>
                    {money(p.net, true)}
                  </div>
                </div>
              );
            })}
            {hidden > 0 ? (
              <div style={{ display: "flex", justifyContent: "center", fontSize: 26, color: OG.muted, height: rowH, alignItems: "center" }}>
                +{hidden} more
              </div>
            ) : null}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: "auto",
              padding: "22px 30px",
              borderRadius: 24,
              background: OG.glass,
              border: `2px solid ${OG.border}`,
            }}
          >
            <div style={{ display: "flex", fontSize: 24, color: OG.muted, textTransform: "uppercase", letterSpacing: 2, fontWeight: 800 }}>
              Total pot
            </div>
            <div style={{ display: "flex", fontSize: 54, fontWeight: 800, color: OG.cyan, letterSpacing: -1 }}>{money(pot)}</div>
          </div>
        </div>
      </OgFrame>
    ),
    { ...base, ...SIZE },
  );
}
