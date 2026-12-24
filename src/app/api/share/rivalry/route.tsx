import { ImageResponse } from "next/og";
import { groupPicture } from "@/lib/groups/pictures";
import { Avatar, DefaultCard, OG, OgFrame, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg, fetchPlayerRows } from "@/lib/og-data";
import { fit } from "@/lib/poll-poster-ui";
import { computeRivalryCardData, type RivalryCardData } from "@/lib/rivalry-poster-data";

// Shareable "You vs <rival>" head-to-head card (F9's 1st sub-pick):
//   GET /api/share/rivalry?a=<name>&b=<name>
// 1200x630, the same landscape share-card format as /api/share/game/<id> and
// /api/share/poll — built with this app's real next/og machinery (OgFrame,
// Avatar, StatTile, the vendored local Geist fonts), not the raw CSS from the
// reviewed mockup. Shared from /rivals via ShareRivalryButton.tsx, reusing
// the exact navigator.share-with-file pattern ShareAwardsButton.tsx already
// uses for the awards-night card.
//
// Public on purpose, like every other /api/share/* route: /rivals already
// shows these same head-to-head numbers to anyone with the link, signed in
// or not.
export const dynamic = "force-dynamic";

const EMPTY_HEADERS = { "Cache-Control": "no-store", "x-poster-empty": "1" };
const CACHE = "public, max-age=0, s-maxage=600, stale-while-revalidate=86400";

function RivalryCard({ data, avatars }: { data: RivalryCardData; avatars: Record<string, string | null> }) {
  const { a, b, aNetPence, bNetPence, sharedGames, aAhead, bAhead, netLeadPence, leader } = data;
  const sides = [
    { name: a, net: aNetPence / 100, ahead: aAhead, other: bAhead },
    { name: b, net: bNetPence / 100, ahead: bAhead, other: aAhead },
  ];
  // Each on their own side, like a scoreboard.
  const score = ({ ahead, other }: (typeof sides)[number]) => (
    <div style={{ display: "flex", width: 150, justifyContent: "center", fontSize: ahead > 9 ? 120 : 150, fontWeight: 900, letterSpacing: -6, lineHeight: 1, color: ahead >= other ? OG.neon : "rgba(250,250,250,0.6)" }}>
      {ahead}
    </div>
  );
  const [left, right] = sides.map((s) => (
    <div key={s.name} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 340 }}>
      <Avatar name={s.name} src={avatars[s.name]} size={206} ring={netColor(s.net)} />
      <div style={{ display: "flex", fontSize: fit(s.name, 330, 50), fontWeight: 900, marginTop: 12, letterSpacing: -1 }}>{s.name}</div>
      <div style={{ display: "flex", fontSize: 46, fontWeight: 900, color: netColor(s.net), letterSpacing: -1.5, lineHeight: 1.1 }}>
        {money(s.net, true)}
      </div>
    </div>
  ));

  return (
    <OgFrame eyebrow="Head to head">
      <div style={{ display: "flex", flex: 1, alignItems: "center", justifyContent: "space-between" }}>
        {left}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            {score(sides[0])}
            <div style={{ display: "flex", width: 34, height: 12, borderRadius: 6, background: "rgba(250,250,250,0.35)" }} />
            {score(sides[1])}
          </div>
          <div style={{ display: "flex", fontSize: 28, fontWeight: 800, color: "rgba(250,250,250,0.75)", marginTop: 10 }}>nights finished ahead</div>
        </div>
        {right}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "18px 24px",
          borderRadius: 26,
          background: OG.glass,
          border: `2px solid ${OG.border}`,
          fontSize: 34,
          fontWeight: 800,
        }}
      >
        {leader ? `${leader}'s ${money(netLeadPence / 100)} better off` : "Dead level on money"} after {sharedGames === 1 ? "one night" : `${sharedGames} nights`} together
      </div>
    </OgFrame>
  );
}

export const GET = groupPicture(async (sb, req) => {
  const { searchParams } = new URL(req.url);
  const base = await ogOptions();

  let games;
  try {
    games = await fetchAllGamesForOg(sb);
  } catch {
    return new ImageResponse(<DefaultCard />, { ...base, status: 503, headers: EMPTY_HEADERS });
  }

  const result = computeRivalryCardData(games, searchParams.get("a"), searchParams.get("b"));
  if (!result.ok) {
    return new ImageResponse(<DefaultCard />, { ...base, status: 404, headers: EMPTY_HEADERS });
  }

  const avatars = await loadAvatars(await fetchPlayerRows(sb), [result.data.a, result.data.b]);

  return new ImageResponse(<RivalryCard data={result.data} avatars={avatars} />, {
    ...base,
    headers: { "Cache-Control": CACHE },
  });
});
