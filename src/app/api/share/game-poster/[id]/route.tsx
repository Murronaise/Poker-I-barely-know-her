import { ImageResponse } from "next/og";
import type { CSSProperties, ReactNode } from "react";
import { loadAvatars, initials, money } from "@/lib/og";
import { fetchGameForOg, fetchPlayerRows } from "@/lib/og-data";
import { formatGameDate } from "@/lib/format";
import { computePosterResult, demoGame, type PosterPlayer } from "@/lib/game-poster-data";
import { BrandBar, Headline, POSTER_COLORS, PosterShell, loadPosterFonts } from "@/lib/poll-poster-ui";
import { supabase } from "@/lib/supabase";
import { fetchGameEventLog } from "@/lib/game-events-db";
import { computeStoryOfTheNight, hasStory, type StoryOfTheNight as StoryData } from "@/lib/story-of-night";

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

const C = POSTER_COLORS;

type Avatars = Record<string, string | null>;

// ---------------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------------

/** Font size that fits `text` in `maxW` (Geist 800-900 caps-ish width). */
function fit(text: string, maxW: number, base: number, k = 0.6): number {
  return Math.max(20, Math.min(base, Math.floor(maxW / Math.max(1, text.length * k))));
}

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

function Crown({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 24 18">
      <path d="M1 4 L6.5 9 L12 1 L17.5 9 L23 4 L20.5 17 H3.5 Z" fill={color} />
    </svg>
  );
}

const STAR = "M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z";

function Sparkle({ x, y, size, color, glow = true }: { x: number; y: number; size: number; color: string; glow?: boolean }) {
  return (
    <div style={{ display: "flex", position: "absolute", left: x - size / 2, top: y - size / 2, width: size, height: size }}>
      <svg width={size} height={size} viewBox="-6 -6 36 36">
        <defs>
          <filter id="sg" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" />
          </filter>
        </defs>
        {glow ? <path d={STAR} fill={color} filter="url(#sg)" opacity={0.85} /> : null}
        <path d={STAR} fill={color} />
      </svg>
    </div>
  );
}

/** Confetti bit: a small rotated rounded bar. */
function Bit({ x, y, w, color, rot }: { x: number; y: number; w: number; color: string; rot: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: w,
        height: Math.round(w * 0.38),
        borderRadius: w,
        background: color,
        transform: `rotate(${rot}deg)`,
        opacity: 0.9,
      }}
    />
  );
}

/** Round photo (or initials) with a coloured ring and optional glow. */
function Av({ name, src, size, ring, glow }: { name: string; src: string | null | undefined; size: number; ring: string; glow?: string }) {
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
        boxShadow: glow ? `0 0 ${Math.round(size * 0.28)}px ${glow}` : "0 10px 30px rgba(0,0,0,0.5)",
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

function PodiumSpot({ p, avatars, size, first }: { p: PosterPlayer; avatars: Avatars; size: number; first: boolean }) {
  const amount = money(p.net, true);
  const w = first ? 380 : 270;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
      {first ? (
        <div style={{ display: "flex", marginBottom: 12 }}>
          <Crown size={Math.round(size * 0.3)} color={C.neon} />
        </div>
      ) : null}
      <Av
        name={p.name}
        src={avatars[p.name]}
        size={size}
        ring={first ? "linear-gradient(140deg, #7DFF5A 0%, #39FF14 45%, #22D3EE 100%)" : "rgba(57,255,20,0.75)"}
        glow={first ? "rgba(57,255,20,0.65)" : "rgba(57,255,20,0.25)"}
      />
      <Txt size={fit(p.name, w - 10, first ? 52 : 36)} maxW={w - 10} style={{ marginTop: first ? 22 : 16 }}>{p.name}</Txt>
      <Txt
        size={fit(amount, w - 10, first ? 76 : 46, 0.62)}
        weight={900}
        color={C.neon}
        style={{ marginTop: 4, textShadow: first ? "0 0 30px rgba(57,255,20,0.75)" : "0 0 18px rgba(57,255,20,0.45)" }}
      >
        {amount}
      </Txt>
    </div>
  );
}

function ReminderCard() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: INNER,
        padding: "34px 48px 38px",
        borderRadius: 34,
        backgroundImage: "linear-gradient(165deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.035) 100%)",
        border: "1.5px solid rgba(255,255,255,0.15)",
        boxShadow: "0 24px 60px rgba(0,0,0,0.5)",
      }}
    >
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
          gap: 14,
          marginTop: 26,
          padding: "16px 34px",
          borderRadius: 999,
          background: "linear-gradient(90deg, #39FF14 0%, #7DFF5A 100%)",
          boxShadow: "0 0 30px rgba(57,255,20,0.6), 0 0 80px rgba(57,255,20,0.3)",
          color: C.ink,
          fontSize: 30,
          fontWeight: 900,
          letterSpacing: -0.3,
        }}
      >
        Open the app to pay
        <svg width={28} height={28} viewBox="0 0 24 24">
          <path d="M5 12 H19 M13 6 L19 12 L13 18" fill="none" stroke={C.ink} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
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
          { text: `rebought the most — ${rebuys}×` },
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
  const podium = winners.slice(0, 3);
  const extras = winners.slice(3, 3 + MAX_EXTRAS);
  const more = winners.length - 3 - extras.length;
  const many = extras.length > 4;
  const firstAv = extras.length ? (many ? 170 : 196) : 236;
  const sideAv = extras.length ? (many ? 118 : 136) : 158;
  const order = podium.length === 3 ? [podium[1], podium[0], podium[2]] : podium.length === 2 ? [podium[1], podium[0]] : podium;
  const cx = INNER / 2;
  const avTop = Math.round(firstAv * 0.3) + 12; // crown + gap above the #1 avatar
  const glowBox: CSSProperties = {
    position: "absolute",
    left: cx - 420,
    top: avTop + firstAv / 2 - 330,
    width: 840,
    height: 660,
    backgroundImage: "radial-gradient(circle at 50% 50%, rgba(57,255,20,0.30) 0%, rgba(57,255,20,0.10) 34%, rgba(57,255,20,0) 62%)",
  };
  const ay = avTop + firstAv / 2; // centre line of the #1 avatar
  const r = firstAv / 2;

  return (
    <PosterShell w={W} h={h} pad={PAD}>
      <BrandBar right={date} />
      <div style={{ display: "flex", justifyContent: "center", marginTop: 34 }}>
        <Headline size={136} top="WINNER" bottom="WINNER" />
      </div>
      <div style={{ display: "flex", flex: 1, minHeight: 20 }} />
      {podium.length ? (
        <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", position: "relative", width: INNER }}>
          <div style={glowBox} />
          {/* fanfare: sparkles and a little confetti around the champion */}
          <Sparkle x={cx - r - 46} y={ay - r * 0.55} size={46} color={C.neon} />
          <Sparkle x={cx + r + 40} y={ay - r * 0.8} size={34} color="#FFFFFF" />
          <Sparkle x={cx + r + 70} y={ay + r * 0.05} size={22} color={C.cyan} />
          <Sparkle x={cx - r - 82} y={ay + r * 0.2} size={20} color="#FFFFFF" />
          <Sparkle x={cx - 18} y={-6} size={18} color={C.cyan} glow={false} />
          <Bit x={cx - r - 150} y={ay - r * 0.95} w={22} color={C.cyan} rot={-30} />
          <Bit x={cx + r + 120} y={ay - r * 0.45} w={20} color={C.neon} rot={40} />
          <Bit x={cx + r + 150} y={ay - r * 1.05} w={16} color="#E11D48" rot={-15} />
          <Bit x={cx - r - 120} y={ay - r * 1.2} w={16} color="#FFFFFF" rot={65} />
          <Bit x={cx - r - 190} y={ay - r * 0.2} w={14} color={C.neon} rot={20} />
          <Bit x={cx + r + 200} y={ay - r * 0.15} w={14} color="#FFFFFF" rot={-55} />
          {order.map((p) => (
            <div key={p.name} style={{ display: "flex", marginBottom: p === podium[0] ? 0 : 10 }}>
              <PodiumSpot p={p} avatars={avatars} size={p === podium[0] ? firstAv : sideAv} first={p === podium[0]} />
            </div>
          ))}
        </div>
      ) : null}
      {extras.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14, marginTop: 30, width: INNER }}>
          {extras.map((p) => (
            <div key={p.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 22px 8px 8px", borderRadius: 999, background: "rgba(255,255,255,0.05)", border: "1.5px solid rgba(57,255,20,0.35)" }}>
              <Av name={p.name} src={avatars[p.name]} size={48} ring="rgba(57,255,20,0.7)" />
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

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const demo = new URL(req.url).searchParams.get("demo");

  const isDemo = demo === "1" || demo === "big";
  const fontsP = loadPosterFonts();
  let game: Awaited<ReturnType<typeof fetchGameForOg>>;
  try {
    game = isDemo ? demoGame(demo === "big").game : await fetchGameForOg(id);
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
    fetchPlayerRows(),
    isDemo ? Promise.resolve<Awaited<ReturnType<typeof fetchGameEventLog>>>([]) : fetchGameEventLog(supabase, game.id),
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
}
