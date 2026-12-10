import { ImageResponse } from "next/og";
import { OG, OgFrame, ogOptions } from "@/lib/og";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";
import { MAX_POLL_TILES, fetchPollTiles, type PollTile } from "@/lib/poll-og-data";

// Live link-preview card for the poll: GET /api/share/poll?v=<cache-buster>.
// 1200x630 (what WhatsApp / iMessage expect for a link preview).
//
// A FIXED template: header, exactly four equal date tiles, footer. Only the
// text inside the tiles changes, so nothing grows, wraps or shifts with the
// data. Tiles show date and yes-vote COUNT only; no player names or
// per-person data (see poll-og-data.ts). With fewer than four upcoming dates
// (or on any error) the spare tiles show "—" in the same frame, and the
// route never returns an error status so the preview always renders. `v` is
// ignored here: it only gives each shared link a fresh URL.
export const dynamic = "force-dynamic";

const CACHE = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";
const TILE_W = 255;
const TILE_H = 236;
const GAP = 20;

function parts(label: string): { day: string; date: string } {
  const [day = "", d = "", mon = ""] = label.split(" ");
  return { day: day.toUpperCase(), date: `${d} ${mon}`.trim().toUpperCase() };
}

function Tile({ t }: { t: PollTile | null }) {
  const gameOn = !!t && t.gameOn;
  const accent = gameOn ? OG.neon : OG.cyan;
  const pct = t ? (t.confirmed ? 100 : Math.min(100, Math.round((t.yes / t.min) * 100))) : 0;
  const { day, date } = t ? parts(t.label) : { day: "—", date: "—" };
  const status = !t ? "" : t.confirmed ? "Confirmed" : t.gameOn ? "Game on" : "Votes";
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: TILE_W,
        height: TILE_H,
        padding: "22px 24px",
        borderRadius: 26,
        background: gameOn ? "linear-gradient(160deg, rgba(57,255,20,0.22), rgba(255,255,255,0.04))" : OG.glass,
        border: gameOn ? "2px solid rgba(57,255,20,0.6)" : `2px solid ${OG.border}`,
        opacity: t ? 1 : 0.55,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", fontSize: 24, fontWeight: 800, letterSpacing: 3, color: gameOn ? OG.neon : OG.muted, height: 30 }}>
          {day}
        </div>
        <div style={{ display: "flex", fontSize: 50, fontWeight: 800, letterSpacing: -1.5, height: 60, whiteSpace: "nowrap", overflow: "hidden" }}>
          {date}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", height: 44 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
            <div style={{ display: "flex", fontSize: 40, fontWeight: 800, color: t ? accent : OG.faint }}>{t ? t.yes : "—"}</div>
            <div style={{ display: "flex", fontSize: 24, color: OG.muted }}>{t ? `/ ${t.min}` : ""}</div>
          </div>
          <div style={{ display: "flex", fontSize: 16, fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase", color: gameOn ? OG.neon : OG.faint }}>
            {status}
          </div>
        </div>
        <div style={{ display: "flex", height: 14, borderRadius: 14, background: "rgba(255,255,255,0.1)", marginTop: 6 }}>
          <div style={{ display: "flex", width: `${pct}%`, height: 14, borderRadius: 14, background: accent }} />
        </div>
      </div>
    </div>
  );
}

function PollCard({ tiles }: { tiles: PollTile[] }) {
  const slots: (PollTile | null)[] = Array.from({ length: MAX_POLL_TILES }, (_, i) => tiles[i] ?? null);
  return (
    <OgFrame eyebrow="Poker night">
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05 }}>Vote for poker night</div>
          <div style={{ display: "flex", fontSize: 28, color: OG.neon, fontWeight: 800, marginTop: 6 }}>
            {`${DEFAULT_MIN_PLAYERS}+ votes = game on`}
          </div>
        </div>
        <div style={{ display: "flex", gap: GAP }}>
          {slots.map((t, i) => (
            <Tile key={t?.date ?? `empty-${i}`} t={t} />
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 26, color: OG.muted }}>
          <div style={{ display: "flex" }}>Tap the dates you can make</div>
          <div style={{ display: "flex", fontWeight: 800, color: OG.text }}>Poker I barely know her</div>
        </div>
      </div>
    </OgFrame>
  );
}

export async function GET() {
  const base = await ogOptions();
  const options = { ...base, headers: { "Cache-Control": CACHE } };
  const tiles = await fetchPollTiles(); // [] on no data or any error
  return new ImageResponse(<PollCard tiles={tiles} />, options);
}
