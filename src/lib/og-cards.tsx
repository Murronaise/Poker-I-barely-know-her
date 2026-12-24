// The cards behind the link previews that come in more than one kind: a night
// (for money or for points) and a stretch of nights (a year or a season).

import type { ReactElement } from "react";
import type { HistoricalGame } from "./historical-games";
import { formatMoney } from "./money";
import { Avatar, OG, OgFrame, StatTiles, loadAvatars, money, netColor } from "./og";
import { aggregatePlayers, fetchPlayerRows } from "./og-data";
import { fit } from "./poll-poster-ui";
import { nameList } from "./winner-words";

/** Everyone after the winner, who has the big spot on the left. */
const MAX_ROWS = 4;

export type NightRow = { name: string; place: number; score: string; color: string };

const TONES = {
  money: { accent: OG.neon, rgb: "rgba(57,255,20," },
  points: { accent: "#C4B5FD", rgb: "rgba(167,139,250," },
};

/** Who won, who came next. `rest` is everyone else, best first. */
export async function nightCard({
  eyebrow,
  tone,
  date,
  detail,
  winners,
  score,
  rest,
}: {
  eyebrow: string;
  tone: keyof typeof TONES;
  date: string;
  detail: string;
  /** More than one if they shared it. */
  winners: string[];
  score: string;
  rest: NightRow[];
}): Promise<ReactElement> {
  const { accent, rgb } = TONES[tone];
  // With one too many, the last row says how many more there are.
  const shown = rest.length > MAX_ROWS ? rest.slice(0, MAX_ROWS - 1) : rest;
  const more = rest.length - shown.length;
  const avatars = await loadAvatars(await fetchPlayerRows(), [...winners, ...shown.map((p) => p.name)]);
  return (
    <OgFrame eyebrow={eyebrow}>
      <div style={{ display: "flex", flex: 1, gap: 34 }}>
        <div
          style={{
            width: 390,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 32,
            background: `linear-gradient(165deg, ${rgb}0.26) 0%, ${rgb}0.06) 60%, rgba(255,255,255,0.03) 100%)`,
            border: `2px solid ${rgb}0.6)`,
          }}
        >
          <svg width={56} height={44} viewBox="1 5 22 15" fill={accent}>
            <path d="M2 7l5 4 5-7 5 7 5-4-2 12H4L2 7z" />
          </svg>
          <div style={{ display: "flex", marginTop: 8 }}>
            {winners.slice(0, 3).map((name, i) => (
              <div key={name} style={{ display: "flex", marginLeft: i === 0 ? 0 : -44 }}>
                <Avatar name={name} src={avatars[name]} size={winners.length > 1 ? 140 : 176} ring={accent} />
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: fit(nameList(winners), 340, 50, 0.56), fontWeight: 900, marginTop: 12, letterSpacing: -1 }}>
            {nameList(winners)}
          </div>
          <div style={{ display: "flex", fontSize: 66, fontWeight: 900, color: accent, letterSpacing: -2.5, lineHeight: 1.1 }}>
            {score}
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 58, fontWeight: 900, letterSpacing: -2, lineHeight: 1.1 }}>{date}</div>
          <div style={{ display: "flex", fontSize: 28, color: "rgba(250,250,250,0.75)", marginTop: 6 }}>
            {detail}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 24 }}>
            {shown.map((p) => (
              <div
                key={p.name}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  height: 72,
                  padding: "0 24px 0 20px",
                  borderRadius: 22,
                  background: OG.glass,
                  border: `2px solid ${OG.border}`,
                }}
              >
                <div style={{ display: "flex", width: 26, fontSize: 28, fontWeight: 800, color: OG.muted }}>{p.place}</div>
                <Avatar name={p.name} src={avatars[p.name]} size={50} />
                <div style={{ display: "flex", flex: 1, fontSize: fit(p.name, 280, 33), fontWeight: 800 }}>{p.name}</div>
                <div style={{ display: "flex", fontSize: 35, fontWeight: 900, letterSpacing: -1, color: p.color }}>
                  {p.score}
                </div>
              </div>
            ))}
            {more > 0 ? (
              <div style={{ display: "flex", height: 72, alignItems: "center", paddingLeft: 22, fontSize: 28, fontWeight: 800, color: "rgba(250,250,250,0.7)" }}>
                and {more} more
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </OgFrame>
  );
}

/** The best player over some nights, with the numbers that sum them up. There must be at least one night. */
export async function recapCard({ eyebrow, heading, games }: { eyebrow: string; heading: string; games: HistoricalGame[] }): Promise<ReactElement> {
  const aggs = aggregatePlayers(games).sort((a, b) => b.net - a.net);
  const top = aggs[0];
  const podium = aggs.slice(1, 3);
  const totalPot = games.reduce((s, g) => s + (g.totalPot || 0), 0);
  const bestNight = Math.max(...games.flatMap((g) => g.players.map((p) => p.cashOut - p.buyIn)));
  const avatars = await loadAvatars(await fetchPlayerRows(), [top, ...podium].map((p) => p.name));
  return (
    <OgFrame eyebrow={eyebrow}>
      <div style={{ display: "flex", flex: 1, flexDirection: "column" }}>
        <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 36 }}>
          <Avatar name={top.name} src={avatars[top.name]} size={226} ring={OG.neon} />
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: OG.gold }}>{heading}</div>
            <div style={{ display: "flex", fontSize: fit(top.name, 520, 92), fontWeight: 900, letterSpacing: -3, lineHeight: 1.08 }}>{top.name}</div>
            <div style={{ display: "flex", fontSize: 80, fontWeight: 900, color: netColor(top.net), letterSpacing: -3, lineHeight: 1.08 }}>
              {money(top.net, true)}
            </div>
          </div>
          {podium.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, width: 300 }}>
              {podium.map((p, i) => (
                <div
                  key={p.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                    height: 104,
                    padding: "0 18px",
                    borderRadius: 24,
                    background: OG.glass,
                    border: `2px solid ${OG.border}`,
                  }}
                >
                  <div style={{ display: "flex", fontSize: 28, fontWeight: 800, color: OG.muted }}>{i + 2}</div>
                  <Avatar name={p.name} src={avatars[p.name]} size={64} />
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    <div style={{ display: "flex", fontSize: fit(p.name, 160, 28), fontWeight: 800 }}>{p.name}</div>
                    <div style={{ display: "flex", fontSize: 30, fontWeight: 900, letterSpacing: -1, color: netColor(p.net) }}>{money(p.net, true)}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <StatTiles
          tiles={[
            { label: games.length === 1 ? "Night" : "Nights", value: String(games.length) },
            { label: "Players", value: String(aggs.length) },
            { label: "In the pots", value: formatMoney(totalPot, { short: true }), color: OG.cyan },
            { label: "Best night", value: money(bestNight, true), color: OG.neon },
          ]}
        />
      </div>
    </OgFrame>
  );
}
