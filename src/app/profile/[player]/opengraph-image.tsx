import { ImageResponse } from "next/og";
import {
  Avatar,
  DefaultCard,
  OG,
  OG_CONTENT_TYPE,
  OG_SIZE,
  OgFrame,
  StatTile,
  loadAvatar,
  money,
  netColor,
  ogOptions,
} from "@/lib/og";
import { fetchAliasMap } from "@/lib/aliases-db";
import { canonicalisePlayerName } from "@/lib/player-aliases";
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
          <div style={{ display: "flex", alignItems: "center", gap: 44 }}>
            <Avatar name={name} src={avatar} size={220} ring={net >= 0 ? OG.neon : OG.red} />
            <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <div style={{ display: "flex", fontSize: 96, fontWeight: 800, letterSpacing: -3, lineHeight: 1.05 }}>
                {name}
              </div>
              <div style={{ display: "flex", fontSize: 26, fontWeight: 800, color: OG.muted, letterSpacing: 3, textTransform: "uppercase", marginTop: 8 }}>
                Lifetime net
              </div>
              <div style={{ display: "flex", fontSize: 88, fontWeight: 800, color: netColor(net), letterSpacing: -3, lineHeight: 1.05 }}>
                {money(net, true)}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: 20, marginTop: "auto" }}>
            <StatTile label="Nights played" value={String(played)} />
            <StatTile label="Win rate" value={`${winRate}%`} color={OG.cyan} />
            <StatTile label="Best night" value={played ? money(agg!.best, true) : "-"} color={OG.neon} />
          </div>
        </div>
      </OgFrame>
    ),
    await ogOptions(),
  );
}
