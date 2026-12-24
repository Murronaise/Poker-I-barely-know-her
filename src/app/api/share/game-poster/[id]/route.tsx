import { ImageResponse } from "next/og";
import { groupPicture } from "@/lib/groups/pictures";
import type { CSSProperties, ReactNode } from "react";
import { loadAvatars, initials, money } from "@/lib/og";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { computePosterResult, demoGame, type PosterPlayer } from "@/lib/game-poster-data";
import { BrandBar, Headline, NO_MASK, POSTER_COLORS, PosterShell, fit, loadPosterFonts } from "@/lib/poll-poster-ui";
import { boxGlow, circleGlow } from "@/lib/soft-glow";
import { fetchGameEventLog } from "@/lib/game-events-db";
import { computeStoryOfTheNight, hasStory, type StoryOfTheNight as StoryData } from "@/lib/story-of-night";
import { howManyTimes } from "@/lib/story-words";

// Results poster for the group chat after a game (shared by the admin's
// "Share results on WhatsApp" button on /games/history/<id>):
//   GET /api/share/game-poster/<id>?v=<cache-buster>[&demo=1|big]
// 1080x1350 portrait, same visual system as /api/share/poll-poster.
//
// A winners celebration (crowned podium for the top 3, a strip for the rest)
// plus one generic "settle up in the app" card. Nothing on it depends on who
// has paid, so a copy forwarded days later is never out of date: the only
// data is each winner's POKER net (cash-out − buy-in, same as the Standings
// tab and /api/share/game/<id>; food is not part of it).
//
// Public on purpose, like /api/share/game: the game page shows the same nets
// to anyone with the link. `v` is ignored: it only gives each share a fresh
// URL. demo=1 is a sample game; demo=big is 12 players with long names.
//
// It has to be quick: a phone only opens its share sheet within a few seconds of
// the tap. So everything on the podium that isn't words or photos is one drawing,
// and so is the bottom card (poll-poster-ui.tsx says why).
export const dynamic = "force-dynamic";

const W = 1080;
const H = 1350;
// F9's "story of the night" block adds real content height on top of the
// fixed-size canvas; grow the canvas by this much (rather than compress
// everything else) whenever there's at least one line to show, so the
// closing "Lost tonight? / Open the app to pay" card never gets pushed
// below the bottom edge and silently clipped out of the PNG.
const STORY_EXTRA_H = 230;
const PAD = 72;
const INNER = W - PAD * 2;
const CACHE = "public, max-age=0, s-maxage=86400, stale-while-revalidate=86400";
// Data errors and blank posters must never be cached: the share button treats
// x-poster-empty as a failure and retries.
const EMPTY_HEADERS = { "Cache-Control": "no-store", "x-poster-empty": "1" };
const MAX_EXTRAS = 8;
/** Under a small photo: what `box-shadow: 0 10px 30px rgba(0,0,0,0.5)` looks like, without the slow blur. */
const PILL_SHADOW =
  "radial-gradient(circle closest-side, rgba(0,0,0,0.36), rgba(0,0,0,0.29) 20%, rgba(0,0,0,0.14) 40%, rgba(0,0,0,0.037) 60%, rgba(0,0,0,0.005) 80%, rgba(0,0,0,0))";

const C = POSTER_COLORS;

type Avatars = Record<string, string | null>;

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

function Txt({ children, size, weight = 800, color = C.text, maxW, style }: { children: string; size: number; weight?: number; color?: string; maxW?: number; style?: CSSProperties }) {
  return (
    <div
      style={{
        display: "block",
        fontSize: size,
        fontWeight: weight,
        color,
        lineHeight: 1.1,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        ...(maxW ? { maxWidth: maxW } : {}),
        ...style,
      }}
    >
      {children}
    </div>
  );
}

const CROWN = "M1 4 L6.5 9 L12 1 L17.5 9 L23 4 L20.5 17 H3.5 Z";
const STAR = "M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z";

type Sparkle = { x: number; y: number; size: number; color: string; glow?: boolean };

/** A four-pointed star. Its glow is two soft ovals, crossed. */
function sparkle({ x, y, size, color, glow = true }: Sparkle, i: number) {
  return (
    <g key={i} transform={`translate(${x} ${Math.round(y)}) scale(${size / 36})`}>
      {glow ? (
        <>
          <radialGradient id={`sparkle${i}`}>
            <stop offset="0" stopColor={color} stopOpacity="0.6" />
            <stop offset="0.25" stopColor={color} stopOpacity="0.47" />
            <stop offset="0.5" stopColor={color} stopOpacity="0.22" />
            <stop offset="0.75" stopColor={color} stopOpacity="0.06" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
          <ellipse rx="15" ry="9" fill={`url(#sparkle${i})`} />
          <ellipse rx="9" ry="15" fill={`url(#sparkle${i})`} />
        </>
      ) : null}
      <path d={STAR} fill={color} transform="translate(-12 -12)" />
    </g>
  );
}

type Bit = { x: number; y: number; w: number; color: string; rot: number };

/** Confetti: a small rotated rounded bar. */
function bit({ x, y, w, color, rot }: Bit, i: number) {
  const h = Math.round(w * 0.38);
  return (
    <rect key={i} x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={color} fillOpacity="0.9" transform={`translate(${x + w / 2} ${Math.round(y) + h / 2}) rotate(${rot})`} />
  );
}

/** Round photo (or initials) with a coloured ring. */
function Av({ name, src, size, ring }: { name: string; src: string | null | undefined; size: number; ring: string }) {
  const bw = Math.max(3, Math.round(size / 24));
  const inner = size - bw * 2;
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: size,
        height: size,
        borderRadius: size,
        padding: bw,
        background: ring,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} width={inner} height={inner} alt="" style={{ borderRadius: inner, objectFit: "cover" }} />
      ) : (
        <div
          style={{
            display: "flex",
            width: inner,
            height: inner,
            borderRadius: inner,
            alignItems: "center",
            justifyContent: "center",
            background: "linear-gradient(140deg, #232A36 0%, #12161E 100%)",
            fontSize: Math.round(inner * 0.38),
            fontWeight: 900,
            color: C.text,
          }}
        >
          {initials(name)}
        </div>
      )}
    </div>
  );
}

/**
 * The glow of an amount's letters: a soft bar with rounded ends, in three pieces
 * that meet. They're a list, since Satori gives a fragment a box of its own.
 */
function amountGlow(size: number, opacity: number) {
  // Matched to a real blur at 76px, so everything is in 76ths of the text's size.
  const px = (n: number) => Math.round((n * size) / 76);
  const fade = [0.405, 0.356, 0.211, 0.067, 0.01, 0].map((a) => `rgba(50,255,0,${(a * opacity).toFixed(3)})`);
  const out = fade.join(", ");
  const pieces: CSSProperties[] = [
    { left: -px(62), width: px(62) + px(65), backgroundImage: `radial-gradient(ellipse farthest-side at 100% 50%, ${out})` },
    { left: px(65), right: px(30), backgroundImage: `linear-gradient(${[...fade.slice(1).reverse(), ...fade].join(", ")})` },
    { right: -px(41), width: px(41) + px(30), backgroundImage: `radial-gradient(ellipse farthest-side at 0% 50%, ${out})` },
  ];
  return pieces.map((piece, i) => <div key={i} style={{ position: "absolute", top: px(-31), height: px(150), ...piece }} />);
}

/**
 * Who stands where on the podium, from left to right, measured from its top left
 * corner. It's worked out here so that the drawing behind them can match.
 */
function planPodium(winners: PosterPlayer[], extras: number) {
  const [big, small] = extras > 4 ? [170, 118] : extras ? [196, 136] : [236, 158];
  const plan = (p: PosterPlayer, first: boolean) => {
    const size = first ? big : small;
    const w = first ? 380 : 270;
    const amount = money(p.net, true);
    const nameSize = fit(p.name, w - 10, first ? 52 : 36);
    const amountSize = fit(amount, w - 10, first ? 76 : 46, 0.62);
    const gap = first ? 22 : 16;
    const h = size + gap + Math.round(nameSize * 1.1) + 4 + Math.round(amountSize * 1.1);
    return { p, first, size, w, amount, nameSize, amountSize, gap, h, left: 0, top: 0 };
  };
  const [first, second, third] = winners.slice(0, 3).map((p, i) => plan(p, i === 0));
  const spots = [second, first, third].filter((spot) => spot !== undefined);
  const crown = { size: Math.round(big * 0.3), left: 0 };
  const top = crown.size * 0.75 + 12; // the crown, then the champion's photo
  const h = top + (first?.h ?? 0);
  let left = (INNER - spots.reduce((sum, spot) => sum + spot.w, 0)) / 2;
  for (const spot of spots) {
    spot.left = left;
    spot.top = Math.round(spot.first ? top : h - 10 - spot.h);
    if (spot.first) crown.left = Math.round(left + (spot.w - crown.size) / 2);
    left += spot.w;
  }
  return { spots, crown, h, big };
}
type Podium = ReturnType<typeof planPodium>;

/** Everything behind the winners: the green light, sparkles, confetti, the crown and a glow round each photo. */
function PodiumArt({ spots, crown, big }: Podium) {
  const cx = INNER / 2;
  const cy = crown.size + 12 + big / 2;
  const r = big / 2;
  const light = 331;
  const sparkles: Sparkle[] = [
    { x: cx - r - 46, y: cy - r * 0.55, size: 46, color: C.neon },
    { x: cx + r + 40, y: cy - r * 0.8, size: 34, color: "#FFFFFF" },
    { x: cx + r + 70, y: cy + r * 0.05, size: 22, color: C.cyan },
    { x: cx - r - 82, y: cy + r * 0.2, size: 20, color: "#FFFFFF" },
    { x: cx - 18, y: -6, size: 18, color: C.cyan, glow: false },
  ];
  const confetti: Bit[] = [
    { x: cx - r - 150, y: cy - r * 0.95, w: 22, color: C.cyan, rot: -30 },
    { x: cx + r + 120, y: cy - r * 0.45, w: 20, color: C.neon, rot: 40 },
    { x: cx + r + 150, y: cy - r * 1.05, w: 16, color: "#E11D48", rot: -15 },
    { x: cx - r - 120, y: cy - r * 1.2, w: 16, color: "#FFFFFF", rot: 65 },
    { x: cx - r - 190, y: cy - r * 0.2, w: 14, color: C.neon, rot: 20 },
    { x: cx + r + 200, y: cy - r * 0.15, w: 14, color: "#FFFFFF", rot: -55 },
  ];
  return (
    <svg width={INNER} height={light * 2} viewBox={`0 ${cy - light} ${INNER} ${light * 2}`} style={{ position: "absolute", left: 0, top: cy - light, transform: NO_MASK }}>
      <radialGradient id="light">
        <stop offset="0" stopColor={C.neon} stopOpacity="0.3" />
        <stop offset="0.548" stopColor={C.neon} stopOpacity="0.1" />
        <stop offset="1" stopColor={C.neon} stopOpacity="0" />
      </radialGradient>
      <circle cx={cx} cy={cy} r={light} fill="url(#light)" />
      {sparkles.map(sparkle)}
      {confetti.map(bit)}
      {spots.map((s, i) =>
        circleGlow({
          id: `photo${i}`,
          cx: s.left + s.w / 2,
          cy: s.top + s.size / 2,
          r: s.size / 2,
          blur: Math.round(s.size * 0.28),
          color: C.glow,
          opacity: s.first ? 0.65 : 0.25,
        }),
      )}
      <path d={CROWN} fill={C.neon} transform={`translate(${crown.left} 0) scale(${crown.size / 24})`} />
    </svg>
  );
}

function PodiumSpot({ spot, src }: { spot: Podium["spots"][number]; src: string | null | undefined }) {
  const { p, first, size, w, amount } = spot;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w, marginTop: spot.top }}>
      <Av name={p.name} src={src} size={size} ring={first ? "linear-gradient(140deg, #7DFF5A 0%, #39FF14 45%, #22D3EE 100%)" : "rgba(57,255,20,0.75)"} />
      <Txt size={spot.nameSize} maxW={w - 10} style={{ marginTop: spot.gap }}>{p.name}</Txt>
      <div style={{ display: "flex", position: "relative", marginTop: 4 }}>
        {amountGlow(spot.amountSize, first ? 0.75 : 0.45)}
        <div style={{ display: "flex", position: "relative", fontSize: spot.amountSize, fontWeight: 900, lineHeight: 1.1, color: C.neon }}>{amount}</div>
      </div>
    </div>
  );
}

// The card at the bottom always says the same, so its size is fixed and its shadow,
// edge, button and arrow can be one drawing.
const CARD_H = 327;
const BUTTON = { x: 264, y: 217, w: 408, h: 71, round: 35.5 };

function ReminderCard() {
  const room = PAD; // for the shadow
  const [w, h] = [INNER + room * 2, CARD_H + room * 2];
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", position: "relative", width: INNER, height: CARD_H, paddingTop: 35.5 }}>
      <svg width={w} height={h} viewBox={`${-room} ${-room} ${w} ${h}`} style={{ position: "absolute", left: -room, top: -room, transform: NO_MASK }}>
        <linearGradient id="card" x1="0.0734" y1="-0.0563" x2="0.9266" y2="1.0563">
          <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0.035" />
        </linearGradient>
        <linearGradient id="button">
          <stop offset="0" stopColor="#39FF14" />
          <stop offset="1" stopColor="#7DFF5A" />
        </linearGradient>
        {boxGlow({ id: "shadow", x: 0, y: 0, w: INNER, h: CARD_H, round: 34, drop: 24, blur: 60, color: "#000", opacity: 0.5 })}
        <rect x="0.75" y="0.75" width={INNER - 1.5} height={CARD_H - 1.5} rx="33.25" fill="url(#card)" stroke="#fff" strokeOpacity="0.15" strokeWidth="1.5" />
        {boxGlow({ id: "far", ...BUTTON, blur: 80, color: C.glow, opacity: 0.3 })}
        {boxGlow({ id: "near", ...BUTTON, blur: 30, color: C.glow, opacity: 0.6 })}
        <rect x={BUTTON.x} y={BUTTON.y} width={BUTTON.w} height={BUTTON.h} rx={BUTTON.round} fill="url(#button)" />
        <path
          d="M5 12 H19 M13 6 L19 12 L13 18"
          fill="none"
          stroke={C.ink}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          transform={`translate(${BUTTON.x + BUTTON.w - 62} ${BUTTON.y + 22}) scale(${28 / 24})`}
        />
      </svg>
      <div style={{ display: "flex", fontSize: 50, fontWeight: 900, letterSpacing: -1.5, color: C.text }}>Lost tonight?</div>
      {/* two set lines rather than letting one long line wrap unevenly */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 12, fontSize: 29, fontWeight: 600, lineHeight: 1.35, color: C.muted }}>
        <div style={{ display: "flex" }}>Settle up in the app.</div>
        <div style={{ display: "flex" }}>Winners get paid once most of you have.</div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          position: "absolute",
          left: BUTTON.x + 34,
          top: BUTTON.y,
          height: BUTTON.h,
          color: C.ink,
          fontSize: 30,
          fontWeight: 900,
          letterSpacing: -0.3,
        }}
      >
        Open the app to pay
      </div>
    </div>
  );
}

// F9 "story of the night" (2nd sub-pick): up to three extra lines beneath
// the winners celebration — first out, most rebuys, biggest comeback (see
// src/lib/story-of-night.ts for how each is derived, and why it needs B10's
// event log). Renders nothing at all when none of the three apply, which —
// until that migration is applied in a given environment — is every game,
// since `eventLog` is always `[]` there (see the GET handler below).
function StoryLine({ parts }: { parts: { text: string; bold?: boolean; color?: string }[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 8 }}>
      {parts.map((p, i) => (
        <div key={i} style={{ display: "flex", fontSize: 28, fontWeight: p.bold ? 900 : 600, color: p.color ?? C.muted }}>
          {p.text}
        </div>
      ))}
    </div>
  );
}

function StoryOfTheNight({ story }: { story: StoryData }) {
  if (!hasStory(story)) return null;
  const lines: ReactNode[] = [];
  if (story.firstOut) {
    const { player, minutesIn } = story.firstOut;
    lines.push(
      <StoryLine
        key="first-out"
        parts={[
          { text: player, bold: true, color: C.text },
          { text: `first out, busted ${minutesIn} min in` },
        ]}
      />,
    );
  }
  if (story.mostRebuys) {
    const { player, rebuys } = story.mostRebuys;
    lines.push(
      <StoryLine
        key="most-rebuys"
        parts={[
          { text: player, bold: true, color: C.text },
          { text: `rebought the most: ${howManyTimes(rebuys).toLowerCase()}` },
        ]}
      />,
    );
  }
  if (story.biggestComeback) {
    const { player, finalPence } = story.biggestComeback;
    lines.push(
      <StoryLine
        key="comeback"
        parts={[
          { text: player, bold: true, color: C.text },
          { text: "biggest comeback," },
          { text: money(finalPence / 100, true), bold: true, color: C.neon },
        ]}
      />,
    );
  }
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: INNER,
        padding: "26px 40px",
        borderRadius: 28,
        backgroundImage: "linear-gradient(165deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.03) 100%)",
        border: "1.5px solid rgba(255,255,255,0.14)",
        gap: 14,
      }}
    >
      <div style={{ display: "flex", fontSize: 22, fontWeight: 900, letterSpacing: 3, color: C.muted, textTransform: "uppercase" }}>
        Story of the night
      </div>
      {lines}
    </div>
  );
}

// ---------------------------------------------------------------------------

function Poster({
  winners,
  avatars,
  date,
  story,
  h,
}: {
  winners: PosterPlayer[];
  avatars: Avatars;
  date: string;
  story: StoryData;
  /** Canvas height — H, or H + STORY_EXTRA_H when `story` has something to show. */
  h: number;
}) {
  const extras = winners.slice(3, 3 + MAX_EXTRAS);
  const more = winners.length - 3 - extras.length;
  const podium = planPodium(winners, extras.length);

  return (
    <PosterShell w={W} h={h} pad={PAD}>
      <BrandBar right={date} />
      <div style={{ display: "flex", justifyContent: "center", marginTop: 34 }}>
        <Headline size={136} top="WINNER" bottom="WINNER" />
      </div>
      <div style={{ display: "flex", flex: 1, minHeight: 20 }} />
      {podium.spots.length ? (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-start", position: "relative", width: INNER, height: podium.h }}>
          <PodiumArt {...podium} />
          {podium.spots.map((spot) => (
            <PodiumSpot key={spot.p.name} spot={spot} src={avatars[spot.p.name]} />
          ))}
        </div>
      ) : null}
      {extras.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14, marginTop: 30, width: INNER }}>
          {extras.map((p) => (
            <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 22px 8px 8px", borderRadius: 999, background: "rgba(255,255,255,0.05)", border: "1.5px solid rgba(57,255,20,0.35)" }}>
              <div style={{ display: "flex", position: "relative" }}>
                <div style={{ position: "absolute", left: -46, top: -36, width: 140, height: 140, backgroundImage: PILL_SHADOW }} />
                <Av name={p.name} src={avatars[p.name]} size={48} ring="rgba(57,255,20,0.7)" />
              </div>
              <Txt size={fit(p.name, 140, 25)} maxW={140}>{p.name}</Txt>
              <Txt size={25} weight={900} color={C.neon}>{money(p.net, true)}</Txt>
            </div>
          ))}
          {more > 0 ? (
            <div style={{ display: "flex", alignItems: "center", padding: "0 22px", height: 68, borderRadius: 999, border: "1.5px solid rgba(255,255,255,0.14)", color: C.muted, fontSize: 25, fontWeight: 800 }}>
              {`+${more} more`}
            </div>
          ) : null}
        </div>
      ) : null}
      {hasStory(story) ? (
        <div style={{ display: "flex", justifyContent: "center", width: INNER, marginTop: 28 }}>
          <StoryOfTheNight story={story} />
        </div>
      ) : null}
      <div style={{ display: "flex", flex: 1, minHeight: 30 }} />
      <ReminderCard />
    </PosterShell>
  );
}

// ---------------------------------------------------------------------------

export const GET = groupPicture(async (sb, req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const demo = new URL(req.url).searchParams.get("demo");

  const isDemo = demo === "1" || demo === "big";
  const fontsP = loadPosterFonts();
  let game: Awaited<ReturnType<typeof fetchGameForOg>>;
  try {
    game = isDemo ? demoGame(demo === "big").game : await fetchGameForOg(id, sb);
  } catch {
    return new Response("Couldn't load the game", { status: 503, headers: EMPTY_HEADERS });
  }
  if (!game || game.players.length === 0) return new Response("Not found", { status: 404, headers: EMPTY_HEADERS });

  // No settlement data on purpose: the poster must not depend on who has paid.
  const { winners } = computePosterResult(game, new Set());
  // B10's event log, for F9's "story of the night" lines — demo games have no
  // real id to look up, so skip the (pointless) query there. fetchGameEventLog
  // never throws and resolves to `[]` for an older game or an environment
  // where the game_events migration hasn't been applied yet, in which case
  // `story` below comes back with every line null and nothing extra renders.
  const [fonts, rows, eventLog] = await Promise.all([
    fontsP,
    fetchPlayerRows(sb),
    isDemo ? Promise.resolve<Awaited<ReturnType<typeof fetchGameEventLog>>>([]) : fetchGameEventLog(sb, game.id),
  ]);
  // Players table unreadable (fetchPlayerRows swallows errors into []): the
  // poster would have no photos. Don't cache that.
  const blank = winners.length === 0 || (!isDemo && rows.length === 0);
  const avatars = await loadAvatars(rows, winners.map((p) => p.name));
  const date = (formatGameDate(game.playedAt ?? game.date, { weekday: true, year: false }) || game.date).toUpperCase();
  const finalNetPenceByPlayer = new Map(
    game.players.map((p) => [p.name.toLowerCase(), Math.round((p.cashOut - p.buyIn) * 100)]),
  );
  const story = computeStoryOfTheNight(eventLog, finalNetPenceByPlayer);
  const posterH = H + (hasStory(story) ? STORY_EXTRA_H : 0);

  return new ImageResponse(<Poster winners={winners} avatars={avatars} date={date} story={story} h={posterH} />, {
    width: W,
    height: posterH,
    ...(fonts.length ? { fonts } : {}),
    headers: blank ? EMPTY_HEADERS : { "Cache-Control": CACHE },
  });
});
