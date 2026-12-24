import { ImageResponse } from "next/og";
import { groupPicture } from "@/lib/groups/pictures";
import { createGroupClient } from "@/lib/groups/service";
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
// returns an error status. On a data error the empty frame is sent with
// `Cache-Control: no-store` and `x-poster-empty: 1` so the app can refuse to share it. `v` is ignored: it only gives each share a fresh URL.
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

export const GET = groupPicture(async (_sb, _req, _ctx, groupId) => {
  const [fonts, data] = await Promise.all([loadPosterFonts(), fetchPollTiles(createGroupClient(groupId))]);
  // A data error still renders the (empty) frame, but must not be cached and is flagged so
  // the app can tell it apart from a genuinely empty poll.
  const headers: Record<string, string> = data.ok
    ? { "Cache-Control": CACHE }
    : { "Cache-Control": "no-store", "x-poster-empty": "1" };
  return new ImageResponse(<Poster tiles={data.tiles} />, {
    width: W,
    height: H,
    ...(fonts.length ? { fonts } : {}),
    headers,
  });
});
