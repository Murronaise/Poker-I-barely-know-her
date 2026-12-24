import { ImageResponse } from "next/og";
import { groupPicture } from "@/lib/groups/pictures";
import { createGroupClient } from "@/lib/groups/service";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";
import { fetchPollTiles, type PollTile } from "@/lib/poll-og-data";
import { OG_SIZE } from "@/lib/og";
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

// Live link-preview card for the poll: GET /api/share/poll?v=<cache-buster>.
// 1200x630 (what WhatsApp / iMessage expect for a link preview). The landscape
// sibling of the poster at /api/share/poll-poster: same look, same pieces
// (src/lib/poll-poster-ui.tsx).
//
// A FIXED template: brand bar, headline row, exactly four equal date tiles.
// Only the text inside the tiles changes, so nothing grows, wraps or shifts
// with the data. Tiles show date and yes-vote COUNT only; no player names or
// per-person data (see poll-og-data.ts). With fewer than four upcoming dates
// (or on any error) the spare tiles show "—" in the same frame, and the
// route never returns an error status so the preview always renders (on a data error it is sent
// `no-store` with `x-poster-empty: 1`). `v` is
// ignored here: it only gives each shared link a fresh URL.
export const dynamic = "force-dynamic";

const { width: W, height: H } = OG_SIZE;
const PAD = 44;
const CACHE = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";

function PollCard({ tiles }: { tiles: PollTile[] }) {
  const inner = W - PAD * 2;
  const gap = 18;
  const tileW = Math.floor((inner - gap * 3) / 4);
  const min = tiles[0]?.min ?? DEFAULT_MIN_PLAYERS;
  return (
    <PosterShell w={W} h={H} pad={PAD} frameInset={18}>
      <BrandBar right="DATE POLL" />
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
        <Headline size={132} align="flex-start" />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 600, letterSpacing: -1, color: C.text }}>Get your votes in</div>
          <div style={{ display: "flex", marginTop: 22 }}>
            <VotesPill size={0.8} min={min} />
          </div>
        </div>
        <div style={{ display: "flex", width: 250, height: 250 }}>
          <CardsArt width={250} height={250} cardW={128} />
        </div>
      </div>
      <div style={{ display: "flex", gap }}>
        {pollSlots(tiles).map((t, i) => (
          <PollDateTile key={t?.date ?? `empty-${i}`} tile={t} w={tileW} compact />
        ))}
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
  return new ImageResponse(<PollCard tiles={data.tiles} />, {
    width: W,
    height: H,
    ...(fonts.length ? { fonts } : {}),
    headers,
  });
});
