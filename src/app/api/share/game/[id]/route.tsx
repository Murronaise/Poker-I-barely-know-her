import { ImageResponse } from "next/og";
import { groupPicture } from "@/lib/groups/pictures";
import { Avatar, DefaultCard, OG, OgFrame, TALL_INNER, TALL_SIZE, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { Headline, fit } from "@/lib/poll-poster-ui";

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

const MAX_ROWS = 14;
/** What's left for the players between the heading and the pot. */
const ROWS_H = 700;
const ROW_GAP = 10;

export const GET = groupPicture(async (sb, _req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const base = await ogOptions();
  const game = await fetchGameForOg(id, sb).catch(() => null);
  if (!game || game.players.length === 0) {
    return new ImageResponse(<DefaultCard tall />, { ...base, ...TALL_SIZE, status: 404 });
  }

  const ranked = game.players
    .map((p) => ({ name: p.name, net: p.cashOut - p.buyIn }))
    .sort((a, b) => b.net - a.net);
  const shown = ranked.slice(0, MAX_ROWS);
  const hidden = ranked.length - shown.length;
  const pot = game.totalPot || game.players.reduce((s, p) => s + p.buyIn, 0);
  const avatars = await loadAvatars(await fetchPlayerRows(sb), shown.map((p) => p.name));
  const date = formatGameDate(game.date, { weekday: true }) || game.date;
  const rows = shown.length + (hidden ? 1 : 0);
  const rowH = Math.min(108, Math.floor((ROWS_H + ROW_GAP) / rows) - ROW_GAP);
  const av = Math.round(rowH * (rowH < 60 ? 0.84 : 0.64));
  const fs = Math.round(rowH * (rowH < 60 ? 0.6 : 0.4)); // a full table still has to be readable

  return new ImageResponse(
    (
      <OgFrame eyebrow="Game result" tall>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <Headline size={112} align="flex-start" top={date.replace(/ \d{4}$/, "").toUpperCase()} bottom="RESULTS" />
          <div style={{ display: "flex", fontSize: 32, color: "rgba(250,250,250,0.75)", marginTop: 26 }}>
            {[game.location, `${game.players.length} players`, game.duration].filter(Boolean).join(", ")}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: ROW_GAP, marginTop: 26 }}>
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
                  <div style={{ display: "flex", width: 44, alignItems: "center", justifyContent: "center", fontSize: fs, fontWeight: 800, color: win ? OG.neon : OG.muted }}>
                    {win ? (
                      <svg width={fs + 6} height={fs + 6} viewBox="0 0 24 24" fill={OG.neon}>
                        <path d="M2 7l5 4 5-7 5 7 5-4-2 12H4L2 7z" />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </div>
                  <Avatar name={p.name} src={avatars[p.name]} size={av} ring={win ? OG.neon : OG.border} />
                  <div style={{ display: "flex", flex: 1, fontSize: fit(p.name, TALL_INNER - av - 370, fs), fontWeight: 800 }}>{p.name}</div>
                  <div style={{ display: "flex", fontSize: fs + 4, fontWeight: 900, letterSpacing: -1, color: netColor(p.net) }}>
                    {money(p.net, true)}
                  </div>
                </div>
              );
            })}
            {hidden > 0 ? (
              <div style={{ display: "flex", justifyContent: "center", fontSize: 26, color: OG.muted, height: rowH, alignItems: "center" }}>
                and {hidden} more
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
            <div style={{ display: "flex", fontSize: 34, color: "rgba(250,250,250,0.75)", fontWeight: 800 }}>
              In the pot
            </div>
            <div style={{ display: "flex", fontSize: 60, fontWeight: 900, color: OG.cyan, letterSpacing: -2, lineHeight: 1.1 }}>{formatMoney(pot, { short: true })}</div>
          </div>
        </div>
      </OgFrame>
    ),
    { ...base, ...TALL_SIZE },
  );
});
