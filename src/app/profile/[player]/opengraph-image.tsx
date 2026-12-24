import { ImageResponse } from "next/og";
import {
  Avatar,
  DefaultCard,
  OG,
  OG_CONTENT_TYPE,
  OG_SIZE,
  OgFrame,
  StatTiles,
  loadAvatar,
  money,
  netColor,
  ogOptions,
} from "@/lib/og";
import { fetchAliasMap } from "@/lib/aliases-db";
import { canonicalisePlayerName } from "@/lib/player-aliases";
import { fit } from "@/lib/poll-poster-ui";
import { supabase } from "@/lib/supabase";
import { aggregatePlayers, fetchAllGamesForOg, fetchPlayerRows, playerNameFromSlug } from "@/lib/og-data";

// Link preview for /profile/<player>: avatar, lifetime net, games, win rate.
export const alt = "Poker Tracker player profile";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ player: string }> }) {
  const { player } = await params;
  const [games, rows, aliases] = await Promise.all([
    fetchAllGamesForOg().catch(() => null),
    fetchPlayerRows(),
    fetchAliasMap(supabase),
  ]);
  if (!games) return new ImageResponse(<DefaultCard />, await ogOptions());
  // A merged name's card shows the canonical player.
  const wanted = canonicalisePlayerName(playerNameFromSlug(player), aliases).toLowerCase();
  const row = rows.find((r) => r.name.toLowerCase() === wanted);
  const agg = aggregatePlayers(
    games.filter((g) => g.players.some((p) => p.name.toLowerCase() === wanted)),
  ).find((a) => a.name.toLowerCase() === wanted);
  if (!row && !agg) return new ImageResponse(<DefaultCard />, await ogOptions());

  const name = agg?.name ?? row!.name;
  const played = agg?.games ?? 0;
  const net = agg?.net ?? 0;
  const winRate = played ? Math.round(((agg?.wins ?? 0) / played) * 100) : 0;
  const avatar = await loadAvatar(row?.avatar_url);

  return new ImageResponse(
    (
      <OgFrame eyebrow="Player profile">
        <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
          <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 48 }}>
            <Avatar name={name} src={avatar} size={258} ring={net >= 0 ? OG.neon : OG.red} />
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div style={{ display: "flex", fontSize: fit(name, 800, 112), fontWeight: 900, letterSpacing: -4, lineHeight: 1.05 }}>{name}</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 18 }}>
                <div style={{ display: "flex", fontSize: 92, fontWeight: 900, color: netColor(net), letterSpacing: -4, lineHeight: 1.1 }}>
                  {money(net, true)}
                </div>
                <div style={{ display: "flex", fontSize: 32, color: "rgba(250,250,250,0.75)" }}>all time</div>
              </div>
            </div>
          </div>
          <StatTiles
            tiles={[
              { label: "Nights played", value: String(played) },
              { label: "Nights won", value: `${winRate}%`, color: OG.cyan },
              { label: "Best night", value: played ? money(agg!.best, true) : "None yet", color: played && agg!.best > 0 ? OG.neon : OG.text },
            ]}
          />
        </div>
      </OgFrame>
    ),
    await ogOptions(),
  );
}
