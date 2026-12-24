// Shared building blocks for the poster-style poll images:
//   /api/share/poll-poster  (1080x1350 portrait, for sharing straight to WhatsApp)
//   /api/share/poll         (1200x630 landscape link-preview card)
//
// Satori (ImageResponse) rules apply: flexbox only, inline styles, every
// <div> with more than one child needs display:flex. Inline <svg> is handed
// to resvg, so SVG gradients and blur filters work there.
//
// Speed: every <svg>, blur and box-shadow makes the server repaint the whole
// picture, about 60 ms each here and several times that on the live site. So
// draw things together in one <svg>, and make glows from gradients (soft-glow.tsx).
import type { ReactNode } from "react";
import { DEFAULT_MIN_PLAYERS } from "@/lib/polls";
import type { PollTile } from "@/lib/poll-og-data";
import { loadLocalFonts, type LoadedFont } from "@/lib/local-fonts";
import { circleGlow } from "@/lib/soft-glow";

export const POSTER_COLORS = {
  bg: "#0E1117",
  neon: "#39FF14",
  /** Neon as it looks in a glow: a real blur loses the last of its blue. */
  glow: "#32FF00",
  cyan: "#22D3EE",
  text: "#FAFAFA",
  muted: "rgba(250,250,250,0.62)",
  faint: "rgba(250,250,250,0.38)",
  ink: "#0E1117",
};
const C = POSTER_COLORS;

/**
 * A move of nothing, for any big <svg>. Satori masks every picture to its own box,
 * which changes nothing but takes 85 ms on one the size of the page. It leaves the
 * mask out when there's a transform.
 */
export const NO_MASK = "translate(0, 0)";

// ---------------------------------------------------------------------------
// Fonts: Geist + Geist Mono, read from the vendored local files
// (src/lib/local-fonts.ts) — Satori can't read woff2, only TTF, and this
// avoids fetching from Google Fonts at request time.
// ---------------------------------------------------------------------------

export type PosterFont = LoadedFont;

let fontsPromise: Promise<PosterFont[]> | null = null;

/**
 * Only the weights the poster templates use (Geist 600/800/900, Geist Mono
 * 500/700), read once per server instance in parallel and kept in a
 * module-level promise.
 */
export function loadPosterFonts(): Promise<PosterFont[]> {
  if (!fontsPromise) {
    fontsPromise = loadLocalFonts([
      { family: "Geist", weights: [600, 800, 900] },
      { family: "Geist Mono", weights: [500, 700] },
    ]).catch((err) => {
      console.warn("[poll-poster-ui] font load failed:", err);
      fontsPromise = null;
      return [];
    });
  }
  return fontsPromise;
}

// ---------------------------------------------------------------------------
// Suits (SVG paths in a 100x100 box)
// ---------------------------------------------------------------------------

export const SPADE =
  "M50 4 C36 24 8 38 8 61 C8 77 21 87 35 84 C41 83 45 79 47 75 C46 84 41 92 32 96 L68 96 C59 92 54 84 53 75 C55 79 59 83 65 84 C79 87 92 77 92 61 C92 38 64 24 50 4 Z";
export const HEART =
  "M50 93 C20 69 5 53 5 32 C5 17 16 7 30 7 C40 7 46 13 50 21 C54 13 60 7 70 7 C84 7 95 17 95 32 C95 53 80 69 50 93 Z";

function Suit({ d, size, color }: { d: string; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path d={d} fill={color} />
    </svg>
  );
}

function f(n: number) {
  return Math.round(n * 100) / 100;
}

/** Font size that fits `text` in `maxW` (Geist 800-900 caps-ish width). */
export function fit(text: string, maxW: number, base: number, k = 0.6): number {
  return Math.max(20, Math.min(base, Math.floor(maxW / Math.max(1, text.length * k))));
}

// ---------------------------------------------------------------------------
// Playing cards
// ---------------------------------------------------------------------------

function CardIndex({ rank, suit, ink, w, flip }: { rank: string; suit: string; ink: string; w: number; flip?: boolean }) {
  const idx = Math.round(w * 0.22);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        position: "absolute",
        ...(flip
          ? { right: w * 0.07, bottom: w * 0.06, transform: "rotate(180deg)" }
          : { left: w * 0.07, top: w * 0.06 }),
      }}
    >
      <div style={{ display: "flex", fontSize: idx, fontWeight: 900, color: ink, lineHeight: 1, letterSpacing: -1 }}>{rank}</div>
      <div style={{ display: "flex", marginTop: 4 }}>
        <Suit d={suit} size={Math.round(idx * 0.7)} color={ink} />
      </div>
    </div>
  );
}

function Card({ rank, suit, red, w, rotate, left, top }: { rank: string; suit: string; red: boolean; w: number; rotate: number; left: number; top: number }) {
  const h = Math.round(w * 1.4);
  const ink = red ? "#E11D48" : "#0E1117";
  return (
    <>
      {/* Drop shadow as a soft gradient: a 70px-blur box-shadow was the single costliest thing to rasterise. */}
      <div
        style={{
          position: "absolute",
          left: left - w * 0.22,
          top: top + h * 0.02,
          width: w * 1.44,
          height: h * 1.34,
          backgroundImage: [
            "radial-gradient(ellipse at 50% 56%, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.42) 27%, rgba(0,0,0,0.12) 44%, rgba(0,0,0,0) 66%)",
            "radial-gradient(ellipse at 50% 50%, rgba(57,255,20,0.2) 0%, rgba(57,255,20,0.16) 38%, rgba(57,255,20,0) 68%)",
          ].join(", "),
        }}
      />
      <div
        style={{
          position: "absolute",
          left,
          top,
          width: w,
          height: h,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: Math.round(w * 0.09),
          background: "linear-gradient(155deg, #FFFFFF 0%, #F1F2F4 55%, #DADDE3 100%)",
          border: "2px solid rgba(255,255,255,0.9)",
          transform: `rotate(${rotate}deg)`,
        }}
      >
        <CardIndex rank={rank} suit={suit} ink={ink} w={w} />
        <Suit d={suit} size={Math.round(w * 0.5)} color={ink} />
        <CardIndex rank={rank} suit={suit} ink={ink} w={w} flip />
      </div>
    </>
  );
}
// ---------------------------------------------------------------------------
// Brand bits
// ---------------------------------------------------------------------------

const LOGO = 58;

/**
 * The NavBar logo: dark chip, neon→cyan rim, 8 edge dashes, spade pip. It's for
 * inside a poster's background <svg>, at the top left of the BrandBar.
 */
export function logo(x: number, y: number) {
  const navSpade =
    "M20 12 C 16 16, 14 18, 14 21 C 14 23, 16 24, 18 23 C 17.5 25, 17 26, 16 27 H 24 C 23 26, 22.5 25, 22 23 C 24 24, 26 23, 26 21 C 26 18, 24 16, 20 12 Z";
  return (
    <g transform={`translate(${x} ${y}) scale(${LOGO / 40})`}>
      <linearGradient id="logo-rim" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#39FF14" />
        <stop offset="100%" stopColor="#00e5ff" />
      </linearGradient>
      <linearGradient id="logo-face" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1a1f29" />
        <stop offset="100%" stopColor="#0E1117" />
      </linearGradient>
      <circle cx="20" cy="20" r="18" fill="url(#logo-face)" stroke="url(#logo-rim)" strokeWidth="2" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <rect key={deg} x="19" y="2" width="2" height="4.5" rx="0.5" fill="#39FF14" transform={`rotate(${deg} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="11" fill="none" stroke="url(#logo-rim)" strokeWidth="1" opacity="0.55" />
      <path d={navSpade} fill="#39FF14" />
    </g>
  );
}

/** The top line of a poster. It leaves a space for the logo, which the background draws. */
export function BrandBar({ right }: { right?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <div style={{ width: LOGO, height: LOGO }} />
        <div
          style={{
            display: "flex",
            fontSize: 30,
            fontWeight: 900,
            letterSpacing: 6,
            color: "transparent",
            backgroundImage: "linear-gradient(100deg, #39FF14 0%, #00e5ff 55%, #39FF14 100%)",
            backgroundClip: "text",
          }}
        >
          POKER TRACKER
        </div>
      </div>
      {right && <div
        style={{
          display: "flex",
          fontFamily: "Geist Mono",
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: 4,
          color: C.muted,
          padding: "10px 20px",
          borderRadius: 999,
          border: "1.5px solid rgba(255,255,255,0.16)",
          background: "rgba(255,255,255,0.04)",
        }}
      >
        {right}
      </div>}
    </div>
  );
}
export function VotesPill({ size = 1, min = DEFAULT_MIN_PLAYERS }: { size?: number; min?: number }) {
  return (
    <div style={{ display: "flex", position: "relative" }}>
      {/* neon halo as a gradient (two big blurred box-shadows were slow to rasterise) */}
      <div
        style={{
          position: "absolute",
          left: -48 * size,
          right: -48 * size,
          top: -40 * size,
          bottom: -40 * size,
          backgroundImage:
            "radial-gradient(ellipse at 50% 50%, rgba(57,255,20,0.6) 0%, rgba(57,255,20,0.45) 36%, rgba(57,255,20,0.14) 51%, rgba(57,255,20,0) 66%)",
        }}
      />
      <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14 * size,
        padding: `${16 * size}px ${30 * size}px`,
        borderRadius: 999,
        background: "linear-gradient(90deg, #39FF14 0%, #7DFF5A 100%)",
        color: C.ink,
        position: "relative",
      }}
    >
      <div style={{ display: "flex", fontSize: 34 * size, fontWeight: 900, letterSpacing: -0.5 }}>{min}+ votes</div>
      <div style={{ display: "flex", width: 8 * size, height: 8 * size, borderRadius: 8, background: C.ink }} />
      <div style={{ display: "flex", fontSize: 34 * size, fontWeight: 900, letterSpacing: -0.5 }}>game on</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Background
// ---------------------------------------------------------------------------

/** The page behind the words: colour glows, felt dots, light streaks, dark edges, a thin frame and the logo. */
function Backdrop({ w, h, pad, frameInset }: { w: number; h: number; pad: number; frameInset: number }) {
  const k = h / 1350;
  /** From a point on the page to its furthest corner. */
  const far = (x: number, y: number) => Math.hypot(Math.max(x, 1 - x) * w, Math.max(y, 1 - y) * h);
  const glows = [
    { x: 0.1, y: 1, color: C.cyan, strength: 0.1, reach: 0.35 },
    { x: 1, y: 0.85, color: C.cyan, strength: 0.24, reach: 0.45 },
    { x: 0, y: 0, color: C.neon, strength: 0.2, reach: 0.4 },
    { x: 0.5, y: 0.3, color: C.neon, strength: 0.26, reach: 0.42 },
  ];
  const streaks = [
    { top: 120, height: 180, strength: 0.07 },
    { top: 520, height: 90, strength: 0.05 },
    { top: 860, height: 240, strength: 0.04 },
  ];
  // Each row of dots is a dashed line whose dashes are only their round ends.
  const dotRows = Array.from({ length: Math.ceil(h / 18) }, (_, i) => `M9 ${i * 18 + 9}H${w}`).join("");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, transform: NO_MASK }}>
      {glows.map(({ x, y, color, strength, reach }, i) => (
        <g key={i}>
          <radialGradient id={`glow${i}`}>
            <stop offset="0" stopColor={color} stopOpacity={strength} />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </radialGradient>
          <circle cx={x * w} cy={y * h} r={far(x, y) * reach} fill={`url(#glow${i})`} />
        </g>
      ))}
      <path d={dotRows} stroke="#fff" strokeOpacity="0.07" strokeWidth="5.1" strokeLinecap="round" strokeDasharray="0 18" />
      {streaks.map(({ top, height, strength }, i) => {
        const y = Math.round(top * k);
        const tall = Math.round(height * k);
        return (
          <g key={i}>
            <linearGradient id={`streak${i}`} x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity={strength} />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <rect x="-400" y={y} width="1900" height={tall} fill={`url(#streak${i})`} transform={`rotate(-24 550 ${y + tall / 2})`} />
          </g>
        );
      })}
      {/* Darkens the whole page by about half, and the corners by more. */}
      <radialGradient id="edges" gradientUnits="userSpaceOnUse" cx={w * 0.5} cy={h * 0.45} r={far(0.5, 0.45)}>
        <stop offset="0.55" stopOpacity="0.55" />
        <stop offset="1" stopOpacity="0.7975" />
      </radialGradient>
      <rect width={w} height={h} fill="url(#edges)" />
      <rect
        x={frameInset + 0.75}
        y={frameInset + 0.75}
        width={w - frameInset * 2 - 1.5}
        height={h - frameInset * 2 - 1.5}
        rx="35.25"
        fill="none"
        stroke="#fff"
        strokeOpacity="0.09"
        strokeWidth="1.5"
      />
      {circleGlow({ id: "logo-glow", cx: pad + LOGO / 2, cy: pad + LOGO / 2, r: LOGO / 2, blur: 28, color: C.glow, opacity: 0.55 })}
      {logo(pad, pad)}
    </svg>
  );
}

/** Canvas + backdrop + padded content column, which starts with a BrandBar. */
export function PosterShell({ w, h, pad, frameInset = 28, children }: { w: number; h: number; pad: number; frameInset?: number; children: ReactNode }) {
  return (
    <div style={{ width: w, height: h, display: "flex", position: "relative", background: C.bg, color: C.text, fontFamily: "Geist" }}>
      <Backdrop w={w} h={h} pad={pad} frameInset={frameInset} />
      <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, display: "flex", flexDirection: "column", padding: pad }}>{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Key art + headline
// ---------------------------------------------------------------------------

/** Fanned A♠ K♥ on a soft neon glow. */
export function CardsArt({ width, height, cardW: cardWidth }: { width: number; height: number; cardW?: number }) {
  const cardW = cardWidth ?? Math.round(width * 0.5);
  const cardH = Math.round(cardW * 1.4);
  const cx = width / 2;
  const top = Math.round((height - cardH) / 2);
  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height,
          backgroundImage: "radial-gradient(circle at 50% 55%, rgba(57,255,20,0.30) 0%, rgba(57,255,20,0.10) 38%, rgba(57,255,20,0) 68%)",
        }}
      />
      <Card rank="A" suit={SPADE} red={false} w={cardW} rotate={-13} left={cx - cardW + 12} top={top - 10} />
      <Card rank="K" suit={HEART} red w={cardW} rotate={10} left={cx - 12} top={top + 12} />
    </div>
  );
}

/** Two stacked lines: metallic white over neon green ("POKER" / "NIGHT" by default). */
export function Headline({
  size,
  align = "center",
  top = "POKER",
  bottom = "NIGHT",
}: {
  size: number;
  align?: "center" | "flex-start";
  top?: string;
  bottom?: string;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align }}>
      {/* The colour only fills the box, so it reaches down past the line for the tail of a "y". */}
      <div style={{ display: "flex", fontSize: size, fontWeight: 900, letterSpacing: -size * 0.045, lineHeight: 0.86, paddingBottom: size * 0.16, marginBottom: -size * 0.16, color: "transparent", backgroundImage: "linear-gradient(180deg, #FFFFFF 0%, #FFFFFF 45%, #C9CED8 100%)", backgroundClip: "text" }}>
        {top}
      </div>
      <div style={{ display: "flex", position: "relative" }}>
        {/* glow behind the green line, a gradient instead of a 70px text-shadow blur */}
        <div
          style={{
            position: "absolute",
            left: -size * 0.22,
            right: -size * 0.22,
            top: -size * 0.18,
            bottom: -size * 0.18,
            backgroundImage:
              "radial-gradient(ellipse at 50% 50%, rgba(57,255,20,0.55) 0%, rgba(57,255,20,0.5) 36%, rgba(57,255,20,0.2) 51%, rgba(57,255,20,0) 68%)",
          }}
        />
        <div
          style={{
            display: "flex",
            position: "relative",
            fontSize: size,
            fontWeight: 900,
            letterSpacing: -size * 0.045,
            lineHeight: 0.86,
            color: C.neon,
          }}
        >
          {bottom}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Date tiles
// ---------------------------------------------------------------------------

/** Four fixed slots; a missing date is null (drawn dimmed with dashes). */
export function pollSlots(tiles: readonly PollTile[], count = 4): (PollTile | null)[] {
  return Array.from({ length: count }, (_, i) => tiles[i] ?? null);
}

/** "Fri 8 Jan" -> FRI / 8 / JAN */
export function tileParts(label: string): { day: string; date: string; mon: string } {
  const [day = "", d = "", mon = ""] = label.split(" ");
  return { day: day.toUpperCase(), date: d, mon: mon.toUpperCase() };
}

function VoteRing({ yes, min, size, color, lit, empty }: { yes: number; min: number; size: number; color: string; lit: boolean; empty?: boolean }) {
  // One arc segment per vote needed.
  const r = 42;
  const segs = Math.max(1, min);
  const gapDeg = segs > 1 ? 14 : 0;
  const arcs: ReactNode[] = [];
  for (let i = 0; i < segs; i++) {
    const a1 = ((-90 + (360 / segs) * i + gapDeg / 2) * Math.PI) / 180;
    // a single full-circle arc can't be drawn with one SVG arc command
    const a2 = ((-90 + (360 / segs) * (i + 1) - gapDeg / 2 - (segs === 1 ? 0.5 : 0)) * Math.PI) / 180;
    const p1 = [50 + r * Math.cos(a1), 50 + r * Math.sin(a1)];
    const p2 = [50 + r * Math.cos(a2), 50 + r * Math.sin(a2)];
    const on = i < yes;
    arcs.push(
      <path
        key={i}
        d={`M${f(p1[0])} ${f(p1[1])} A${r} ${r} 0 ${segs === 1 ? 1 : 0} 1 ${f(p2[0])} ${f(p2[1])}`}
        fill="none"
        stroke={on ? color : "rgba(255,255,255,0.12)"}
        strokeWidth={8}
        strokeLinecap="round"
      />,
    );
  }
  return (
    <div style={{ display: "flex", position: "relative", width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <svg width={size} height={size} viewBox="0 0 100 100" style={{ position: "absolute", left: 0, top: 0 }}>
        <defs>
          <filter id="ringGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <g filter="url(#ringGlow)" opacity={lit ? 0.9 : 0}>{arcs}</g>
        {arcs}
      </svg>
      {empty ? (
        <div style={{ display: "flex", fontSize: size * 0.34, fontWeight: 900, color: C.faint }}>—</div>
      ) : (
        <div style={{ display: "flex", alignItems: "baseline" }}>
          <div style={{ display: "flex", fontSize: size * 0.34, fontWeight: 900, color: yes > 0 ? C.text : C.faint, letterSpacing: -1 }}>{yes}</div>
          <div style={{ display: "flex", fontSize: size * 0.17, fontWeight: 600, color: C.faint, marginLeft: 2 }}>/{min}</div>
        </div>
      )}
    </div>
  );
}

/**
 * Glass date tile: day, date number, month, progress ring, status label.
 * `compact` is the landscape variant (shorter, ring beside the date).
 */
export function PollDateTile({ tile, w, compact = false }: { tile: PollTile | null; w: number; compact?: boolean }) {
  const min = tile?.min ?? DEFAULT_MIN_PLAYERS;
  const yes = tile?.yes ?? 0;
  const confirmed = !!tile?.confirmed;
  const gameOn = !!tile && tile.gameOn && !confirmed;
  const empty = !tile;
  const accent = confirmed || gameOn ? C.neon : C.cyan;
  const need = Math.max(0, min - yes);
  const label = empty ? "—" : confirmed ? "CONFIRMED" : gameOn ? "GAME ON" : yes === 0 ? "BE FIRST" : `${need} MORE`;
  const { day, date, mon } = tile ? tileParts(tile.label) : { day: "—", date: "—", mon: "" };
  const bg = confirmed
    ? "linear-gradient(165deg, #39FF14 0%, #22D3A0 100%)"
    : gameOn
      ? "linear-gradient(165deg, rgba(57,255,20,0.26) 0%, rgba(57,255,20,0.06) 60%, rgba(255,255,255,0.03) 100%)"
      : "linear-gradient(165deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 100%)";
  const ink = confirmed ? C.ink : C.text;
  const ringSize = compact ? 104 : 138;
  const ring = confirmed ? (
    <div style={{ display: "flex", width: ringSize, height: ringSize, borderRadius: ringSize, background: C.ink, alignItems: "center", justifyContent: "center" }}>
      <svg width={ringSize * 0.39} height={ringSize * 0.39} viewBox="0 0 24 24">
        <path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke="#39FF14" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  ) : (
    <VoteRing yes={Math.min(yes, min)} min={min} size={ringSize} color={accent} lit={gameOn} empty={empty} />
  );
  const dayEl = (
    <div style={{ display: "flex", fontFamily: "Geist Mono", fontSize: compact ? 20 : 22, fontWeight: 700, letterSpacing: compact ? 4 : 5, color: confirmed ? C.ink : gameOn ? C.neon : C.muted }}>
      {day}
    </div>
  );
  const dateEl = (
    <div style={{ display: "flex", fontSize: compact ? 66 : 92, fontWeight: 900, letterSpacing: compact ? -3 : -4, lineHeight: 1, marginTop: compact ? 2 : 6, color: ink }}>{date}</div>
  );
  const monEl = (
    <div style={{ display: "flex", fontFamily: "Geist Mono", fontSize: compact ? 17 : 18, fontWeight: 500, letterSpacing: 5, height: compact ? 22 : 24, color: confirmed ? "rgba(14,17,23,0.7)" : C.faint, marginTop: 4 }}>
      {mon}
    </div>
  );
  const pill = (
    <div
      style={{
        display: "flex",
        marginTop: compact ? 12 : 16,
        fontSize: compact ? 17 : 19,
        fontWeight: 800,
        letterSpacing: 2.5,
        padding: compact ? "5px 14px" : "7px 16px",
        borderRadius: 999,
        color: confirmed ? C.neon : gameOn ? C.ink : C.muted,
        background: confirmed ? C.ink : gameOn ? C.neon : "rgba(255,255,255,0.06)",
        boxShadow: gameOn ? "0 0 22px rgba(57,255,20,0.7)" : "0 0 0 rgba(0,0,0,0)",
      }}
    >
      {label}
    </div>
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: w,
        height: compact ? 214 : 436,
        paddingTop: compact ? 18 : 30,
        borderRadius: compact ? 26 : 30,
        backgroundImage: bg,
        opacity: empty ? 0.45 : 1,
        border: confirmed ? "2px solid rgba(255,255,255,0.6)" : gameOn ? "2px solid rgba(57,255,20,0.85)" : "1.5px solid rgba(255,255,255,0.14)",
        boxShadow:
          confirmed || gameOn
            ? "0 0 40px rgba(57,255,20,0.45), 0 20px 50px rgba(0,0,0,0.5)"
            : "0 20px 50px rgba(0,0,0,0.45)",
      }}
    >
      {compact ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
            {dayEl}
            {dateEl}
            {monEl}
          </div>
          {ring}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          {dayEl}
          {dateEl}
          {monEl}
          <div style={{ display: "flex", marginTop: 18 }}>{ring}</div>
        </div>
      )}
      {pill}
    </div>
  );
}
