import { ImageResponse } from "next/og";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";
import { fetchPollTiles, type PollTile } from "@/lib/poll-og-data";
import {
  BrandBar,
  CardsArt,
  Headline,
  POSTER_COLORS as C,
  PollDateTile,
  PosterShell,
  VotesPill,
  loadPosterFonts,
  pollSlots,
} from "@/lib/poll-poster-ui";

// Shareable poster for the "get your votes in" WhatsApp reminder:
// GET /api/share/poll-poster?v=<cache-buster>  (1080x1350, 4:5 portrait).
//
// A fixed template: only the four date tiles carry data (date, yes-vote
// COUNT, confirmed state; never names). Fewer than four upcoming dates, or any
// data error, leaves dimmed "—" tiles in the same frame, and the route never
// returns an error status. `v` is ignored: it only gives each share a fresh URL.
export const dynamic = "force-dynamic";

const W = 1080;
const H = 1350;
const PAD = 72;
const CACHE = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";

function Poster({ tiles }: { tiles: PollTile[] }) {
  const inner = W - PAD * 2;
  const gap = 18;
  const tileW = Math.floor((inner - gap * 3) / 4);
  const min = tiles[0]?.min ?? DEFAULT_MIN_PLAYERS;
  return (
    <PosterShell w={W} h={H} pad={PAD}>
      <BrandBar right="DATE POLL" />
      <div style={{ display: "flex", flex: 1 }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Headline size={184} align="flex-start" />
          <div style={{ display: "flex", fontSize: 46, fontWeight: 600, letterSpacing: -1, color: C.text, marginTop: 28 }}>Get your votes in</div>
        </div>
        <div style={{ display: "flex", width: 300, height: 400 }}>
          <CardsArt width={300} height={400} />
        </div>
      </div>
      <div style={{ display: "flex", flex: 1 }} />
      <div style={{ display: "flex", alignItems: "center" }}>
        <VotesPill size={0.78} min={min} />
      </div>
      <div style={{ display: "flex", gap, marginTop: 28 }}>
        {pollSlots(tiles).map((t, i) => (
          <PollDateTile key={t?.date ?? `empty-${i}`} tile={t} w={tileW} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 34, fontSize: 28, fontWeight: 600, color: C.muted }}>
        Tap the dates you can make in the app
      </div>
    </PosterShell>
  );
}

export async function GET() {
  const [fonts, tiles] = await Promise.all([loadPosterFonts(), fetchPollTiles()]); // tiles: [] on any error
  return new ImageResponse(<Poster tiles={tiles} />, {
    width: W,
    height: H,
    ...(fonts.length ? { fonts } : {}),
    headers: { "Cache-Control": CACHE },
  });
}
