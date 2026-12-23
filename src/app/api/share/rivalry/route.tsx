import { ImageResponse } from "next/og";
import { Avatar, DefaultCard, OG, OgFrame, StatTile, loadAvatars, money, netColor, ogOptions } from "@/lib/og";
import { fetchAllGamesForOg, fetchPlayerRows } from "@/lib/og-data";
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
  const { a, b, aNetPence, bNetPence, sharedGames, aAhead, bAhead, netLeadPence, leader, gamesLeader } = data;
  const aNet = aNetPence / 100;
  const bNet = bNetPence / 100;

  return (
    <OgFrame eyebrow="Head to head">
      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 64 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 280 }}>
            <Avatar name={a} src={avatars[a]} size={128} ring={netColor(aNet)} />
            <div style={{ display: "flex", fontSize: 38, fontWeight: 800, marginTop: 18, letterSpacing: -0.5 }}>{a}</div>
            <div style={{ display: "flex", fontSize: 46, fontWeight: 800, color: netColor(aNet), marginTop: 6 }}>
              {money(aNet, true)}
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 32, fontWeight: 800, color: OG.faint, letterSpacing: 2 }}>VS</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 280 }}>
            <Avatar name={b} src={avatars[b]} size={128} ring={netColor(bNet)} />
            <div style={{ display: "flex", fontSize: 38, fontWeight: 800, marginTop: 18, letterSpacing: -0.5 }}>{b}</div>
            <div style={{ display: "flex", fontSize: 46, fontWeight: 800, color: netColor(bNet), marginTop: 6 }}>
              {money(bNet, true)}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 22, marginTop: 56 }}>
          <StatTile label="Nights together" value={String(sharedGames)} />
          {/* The leader's number first, whichever side they're on: "Toby leads 4–3", never "3–4". */}
          <StatTile
            label={gamesLeader ? `${gamesLeader} leads` : "Dead even"}
            value={`${Math.max(aAhead, bAhead)}–${Math.min(aAhead, bAhead)}`}
          />
          <StatTile
            label={leader ? `${leader}'s net lead` : "Net lead"}
            value={money(netLeadPence / 100)}
            color={leader ? OG.neon : OG.text}
          />
        </div>
      </div>
    </OgFrame>
  );
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const base = await ogOptions();

  let games;
  try {
    games = await fetchAllGamesForOg();
  } catch {
    return new ImageResponse(<DefaultCard />, { ...base, status: 503, headers: EMPTY_HEADERS });
  }

  const result = computeRivalryCardData(games, searchParams.get("a"), searchParams.get("b"));
  if (!result.ok) {
    return new ImageResponse(<DefaultCard />, { ...base, status: 404, headers: EMPTY_HEADERS });
  }

  const avatars = await loadAvatars(await fetchPlayerRows(), [result.data.a, result.data.b]);

  return new ImageResponse(<RivalryCard data={result.data} avatars={avatars} />, {
    ...base,
    headers: { "Cache-Control": CACHE },
  });
}
