// "Who's in?": the vote as a tall picture to send (/api/share/poll-poster), and as
// the smaller one a link shows by itself (/api/share/poll). Dates and how many
// can make it, never who.

import { ImageResponse } from "next/og";
import { createGroupClient } from "./groups/service";
import { fetchPollTiles, type PollTile } from "./poll-og-data";
import { DEFAULT_MIN_PLAYERS } from "./polls";
import { POSTER_COLORS as C, fit, loadPosterFonts } from "./poll-poster-ui";
import { SendPage, Title, Words, sendArt } from "./send-picture";
import { boxGlow } from "./soft-glow";

const LAYOUTS = {
  tall: { w: 1080, h: 1350, side: 44, tileTop: 880, tileH: 300, title: 218, titleTop: 128, scene: "vote" },
  link: { w: 1200, h: 630, side: 56, tileTop: 330, tileH: 260, title: 176, titleTop: 112, scene: "link" },
} as const;
const GAP = 18;
const WIDEST = 300;
const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

const dayOf = (iso: string) => new Date(`${iso}T12:00:00Z`);
const say = (iso: string, how: Intl.DateTimeFormatOptions) => dayOf(iso).toLocaleDateString("en-GB", { ...how, timeZone: "UTC" });

/** "December", or "Dec and Jan" when the dates run into the next month. */
export function votingMonths(dates: string[]): string {
  const months = [...new Set(dates.map((d) => d.slice(0, 7)))].sort().map((m) => `${m}-01`);
  if (months.length === 0) return "";
  if (months.length === 1) return say(months[0], { month: "long" });
  return `${say(months[0], { month: "short" })} and ${say(months[months.length - 1], { month: "short" })}`;
}

export function howItStands({ yes, min, confirmed, gameOn }: PollTile): string {
  if (confirmed) return "Locked in";
  return gameOn ? "It's on" : `Needs ${min - yes} more`;
}

function VotePicture({ tiles, layout, scene }: { tiles: PollTile[]; layout: keyof typeof LAYOUTS; scene: Awaited<ReturnType<typeof sendArt>> }) {
  const L = LAYOUTS[layout];
  const tall = layout === "tall";
  const n = tiles.length;
  const tileW = Math.min(WIDEST, Math.floor((L.w - L.side * 2 - GAP * (n - 1)) / Math.max(1, n)));
  const from = Math.round((L.w - tileW * n - GAP * (n - 1)) / 2);
  const twoMonths = new Set(tiles.map((t) => t.date.slice(0, 7))).size > 1;
  const min = tiles[0]?.min ?? DEFAULT_MIN_PLAYERS;
  const spots = tiles.map((t, i) => ({ t, x: from + i * (tileW + GAP), on: t.gameOn }));

  // Each date fills up with chips. A big group's are smaller, so they stay on one line.
  const chip = Math.min(34, Math.floor((tileW - 32) / Math.max(1, min)) - 7);
  const chipY = L.tileTop + L.tileH - (tall ? 88 : 76);
  const drawing = (
    <>
      <linearGradient id="tile" x2="0" y2="1">
        <stop offset="0" stopColor="#121824" stopOpacity="0.96" />
        <stop offset="1" stopColor="#0a0e15" stopOpacity="0.96" />
      </linearGradient>
      {spots.map(({ t, x, on }, i) => (
        <g key={t.date}>
          {boxGlow({ id: `t${i}`, x, y: L.tileTop, w: tileW, h: L.tileH, round: 30, drop: on ? 0 : 14, blur: 44, color: on ? C.glow : "#000", opacity: on ? 0.42 : 0.6 })}
          <rect x={x + 1} y={L.tileTop + 1} width={tileW - 2} height={L.tileH - 2} rx="29" fill="url(#tile)" stroke={on ? C.neon : "#fff"} strokeOpacity={on ? 1 : 0.2} strokeWidth="2" />
          {chip >= 12
            ? Array.from({ length: t.min }, (_, c) => {
                const r = chip / 2;
                const cx = x + tileW / 2 + (c - (t.min - 1) / 2) * (chip + 7);
                if (c >= t.yes && !t.confirmed) return <circle key={c} cx={cx} cy={chipY} r={r - 1} fill="#fff" fillOpacity="0.09" stroke="#fff" strokeOpacity="0.3" strokeWidth="2" />;
                const edge = r * 0.3;
                return (
                  <g key={c}>
                    <circle cx={cx} cy={chipY} r={r} fill={C.neon} />
                    <circle cx={cx} cy={chipY} r={r - edge / 2} fill="none" stroke="#0f7a1c" strokeWidth={edge} strokeDasharray={`${((r - edge / 2) * Math.PI) / 6}`} />
                  </g>
                );
              })
            : null}
        </g>
      ))}
    </>
  );

  return (
    <SendPage scene={scene} w={L.w} h={L.h} right={votingMonths(tiles.map((t) => t.date))} drawing={drawing}>
      <Title words={["Who's", "in?"]} size={L.title} top={L.titleTop} />
      {tall && n > 0 ? <Words size={44} top={358} weight={600}>Pick every night you can make</Words> : null}
      {spots.map(({ t, x }) => (
        <div key={t.date} style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "absolute", left: x, top: L.tileTop + (tall ? 22 : 14), width: tileW }}>
          <div style={{ display: "flex", fontSize: 36, fontWeight: 800, lineHeight: 1.1, color: "rgba(255,255,255,0.8)" }}>{say(t.date, { weekday: "short" }) + (twoMonths ? `, ${say(t.date, { month: "short" })}` : "")}</div>
          <div style={{ display: "flex", fontSize: tall ? 112 : 100, fontWeight: 900, lineHeight: 1.08, letterSpacing: -5 }}>{String(dayOf(t.date).getUTCDate())}</div>
        </div>
      ))}
      {spots.map(({ t, x, on }) => (
        <Words key={t.date} left={x} w={tileW} top={L.tileTop + L.tileH - (tall ? 62 : 52)} size={tileW < 250 ? 29 : 31} weight={800} color={on ? C.neon : C.text} style={{ letterSpacing: -0.5 }}>
          {howItStands(t)}
        </Words>
      ))}
      {n === 0 ? <Words size={64} top={L.tileTop + 70}>No dates up yet</Words> : null}
      {tall && n > 0 ? (
        <Words size={fit(`${NUMBERS[min] ?? min} of you and it's on. Vote with the link below.`, 992, 38, 0.52)} top={1245} weight={600} style={{ gap: 10 }}>
          <div style={{ display: "flex" }}>{`${NUMBERS[min] ?? min} of you and it's on.`}</div>
          <div style={{ display: "flex", fontWeight: 900, color: C.neon }}>Vote with the link below.</div>
        </Words>
      ) : null}
    </SendPage>
  );
}

const CACHE = "public, max-age=0, s-maxage=300, stale-while-revalidate=600";

/** Never an error status, so a link always has its picture. If the dates couldn't be read it's marked, so the app won't share it. */
export async function votePicture(layout: keyof typeof LAYOUTS, groupId: string): Promise<ImageResponse> {
  const L = LAYOUTS[layout];
  const [fonts, data, scene] = await Promise.all([loadPosterFonts(), fetchPollTiles(createGroupClient(groupId)), sendArt(L.scene)]);
  return new ImageResponse(<VotePicture tiles={data.tiles} layout={layout} scene={scene} />, {
    width: L.w,
    height: L.h,
    ...(fonts.length ? { fonts } : {}),
    headers: data.ok ? { "Cache-Control": CACHE } : { "Cache-Control": "no-store", "x-poster-empty": "1" },
  });
}
