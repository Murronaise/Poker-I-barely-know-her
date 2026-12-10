import type { ReactNode } from "react";
import { ImageResponse } from "next/og";

// PROTOTYPE poster for sharing "vote for poker night" to the group chat as a
// picture: GET /api/share/poll-poster?variant=a|b  (1080x1350, 4:5 portrait).
//
//   a: fixed poster, no data (identical every time).
//   b: same poster system plus four glass date tiles. Uses HARDCODED sample
//      data for now (add &confirmed=1 to preview the CONFIRMED tile state).
//
// Satori (ImageResponse) rules apply: flexbox only, inline styles, every
// <div> with more than one child needs display:flex. Inline <svg> is handed
// to resvg, so SVG gradients and blur filters work there.
export const dynamic = "force-dynamic";

const W = 1080;
const H = 1350;
const PAD = 72;

const C = {
  bg: "#0E1117",
  neon: "#39FF14",
  cyan: "#22D3EE",
  text: "#FAFAFA",
  muted: "rgba(250,250,250,0.62)",
  faint: "rgba(250,250,250,0.38)",
  ink: "#0E1117",
};

// ---------------------------------------------------------------------------
// Fonts: the app's own Geist (next/font/google in layout.tsx) + Geist Mono.
// Satori can't read woff2, and Google Fonts serves TTF to a UA-less request.
// ---------------------------------------------------------------------------

type Weight = 400 | 500 | 600 | 700 | 800 | 900;
type Font = { name: string; data: ArrayBuffer; weight: Weight; style: "normal" };

let fontsPromise: Promise<Font[]> | null = null;

async function fetchTimeout(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, cache: "force-cache" });
  } finally {
    clearTimeout(t);
  }
}

async function googleFont(family: string, weight: Weight): Promise<Font> {
  const css = await (
    await fetchTimeout(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`, 3000)
  ).text();
  const m = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/);
  if (!m) throw new Error(`no ttf for ${family} ${weight}`);
  const res = await fetchTimeout(m[1], 3000);
  if (!res.ok) throw new Error(`font ${res.status}`);
  return { name: family, data: await res.arrayBuffer(), weight, style: "normal" };
}

function loadFonts(): Promise<Font[]> {
  if (!fontsPromise) {
    fontsPromise = Promise.all([
      googleFont("Geist", 400),
      googleFont("Geist", 600),
      googleFont("Geist", 800),
      googleFont("Geist", 900),
      googleFont("Geist Mono", 500),
      googleFont("Geist Mono", 700),
    ]).catch((err) => {
      console.warn("[poll-poster] font fetch failed:", err);
      fontsPromise = null;
      return [];
    });
  }
  return fontsPromise;
}

// ---------------------------------------------------------------------------
// Suits (SVG paths in a 100x100 box)
// ---------------------------------------------------------------------------

const SPADE =
  "M50 4 C36 24 8 38 8 61 C8 77 21 87 35 84 C41 83 45 79 47 75 C46 84 41 92 32 96 L68 96 C59 92 54 84 53 75 C55 79 59 83 65 84 C79 87 92 77 92 61 C92 38 64 24 50 4 Z";
const HEART =
  "M50 93 C20 69 5 53 5 32 C5 17 16 7 30 7 C40 7 46 13 50 21 C54 13 60 7 70 7 C84 7 95 17 95 32 C95 53 80 69 50 93 Z";
const CLUB =
  "M50 6 C38 6 30 15 30 26 C30 32 32 36 35 40 C31 37 27 36 23 36 C12 36 4 45 4 56 C4 67 13 76 24 76 C33 76 40 71 46 63 C45 78 40 88 32 95 L68 95 C60 88 55 78 54 63 C60 71 67 76 76 76 C87 76 96 67 96 56 C96 45 88 36 77 36 C73 36 69 37 65 40 C68 36 70 32 70 26 C70 15 62 6 50 6 Z";
const DIAMOND = "M50 3 C60 22 72 38 90 50 C72 62 60 78 50 97 C40 78 28 62 10 50 C28 38 40 22 50 3 Z";

function Suit({ d, size, color }: { d: string; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path d={d} fill={color} />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Isometric poker chips (pure SVG)
// ---------------------------------------------------------------------------

type ChipColors = { face: string; faceHi: string; side: string; sideHi: string; stripe: string; inner: string; ring: string };

const CHIPS: Record<"green" | "black" | "white" | "cyan", ChipColors> = {
  green: { face: "#1FAE3E", faceHi: "#4CFF2E", side: "#0F5E22", sideHi: "#22A03F", stripe: "#F4F4F5", inner: "#178A33", ring: "#F4F4F5" },
  black: { face: "#1A1F29", faceHi: "#2B3242", side: "#07090D", sideHi: "#202634", stripe: "#39FF14", inner: "#11151D", ring: "#39FF14" },
  white: { face: "#E9EAEE", faceHi: "#FFFFFF", side: "#A9ADB8", sideHi: "#E4E6EB", stripe: "#22D3EE", inner: "#D6D9E0", ring: "#0E9FB8" },
  cyan: { face: "#16B8D4", faceHi: "#5BEBFF", side: "#0A5F70", sideHi: "#1398B0", stripe: "#F4F4F5", inner: "#0F94AD", ring: "#F4F4F5" },
};

type ChipKind = keyof typeof CHIPS;

function pt(cx: number, cy: number, rx: number, ry: number, a: number): [number, number] {
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
}

function f(n: number) {
  return Math.round(n * 100) / 100;
}

/** One chip whose TOP face is centred on (cx, cy). h = edge thickness. */
function chip(key: string, kind: ChipKind, cx: number, cy: number, rx: number, h: number, tilt = 0.36, spin = 0.2): ReactNode {
  const c = CHIPS[kind];
  const ry = rx * tilt;
  const L = cx - rx;
  const R = cx + rx;
  const side = `M${f(L)} ${f(cy)} L${f(L)} ${f(cy + h)} A${f(rx)} ${f(ry)} 0 0 0 ${f(R)} ${f(cy + h)} L${f(R)} ${f(cy)} Z`;

  // Edge inserts: 8 around the rim; only the front half (sin > 0) shows.
  const stripes: ReactNode[] = [];
  const n = 6;
  const half = (Math.PI / n) * 0.3;
  for (let i = 0; i < n; i++) {
    const mid = (i / n) * Math.PI * 2 + spin;
    let a1 = mid - half;
    let a2 = mid + half;
    // keep to the visible front arc (0..PI)
    const norm = (x: number) => ((x % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    a1 = norm(a1);
    a2 = norm(a2);
    if (a2 < a1) continue;
    if (a1 >= Math.PI) continue;
    a1 = Math.max(a1, 0.02);
    a2 = Math.min(a2, Math.PI - 0.02);
    if (a2 <= a1) continue;
    const [x1, y1] = pt(cx, cy, rx, ry, a1);
    const [x2, y2] = pt(cx, cy, rx, ry, a2);
    stripes.push(
      <path
        key={`${key}-s${i}`}
        d={`M${f(x1)} ${f(y1)} A${f(rx)} ${f(ry)} 0 0 1 ${f(x2)} ${f(y2)} L${f(x2)} ${f(y2 + h)} A${f(rx)} ${f(ry)} 0 0 0 ${f(x1)} ${f(y1 + h)} Z`}
        fill={c.stripe}
      />,
    );
  }

  const rimR = 0.86;
  const circ = Math.PI * 2 * rx * rimR; // approx, good enough for dash spacing
  const dash = circ / 16;
  return (
    <g key={key}>
      <path d={side} fill={`url(#side-${kind})`} />
      {stripes}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#face-${kind})`} />
      <ellipse
        cx={cx}
        cy={cy}
        rx={rx * rimR}
        ry={ry * rimR}
        fill="none"
        stroke={c.stripe}
        strokeWidth={rx * 0.13}
        strokeDasharray={`${f(dash * 0.55)} ${f(dash * 1.45)}`}
        transform={`translate(${f(cx)} ${f(cy)}) scale(1 ${tilt}) translate(${f(-cx)} ${f(-cy)})`}
        opacity={0.95}
      />
      <ellipse cx={cx} cy={cy} rx={rx * 0.6} ry={ry * 0.6} fill={c.inner} />
      <ellipse cx={cx} cy={cy} rx={rx * 0.6} ry={ry * 0.6} fill="none" stroke={c.ring} strokeWidth={1.6} strokeDasharray="4 4" opacity={0.8} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={1} />
    </g>
  );
}

function stack(key: string, kinds: ChipKind[], cx: number, baseY: number, rx: number, h: number, jitter: number[] = []): ReactNode[] {
  // baseY = top-face centre of the BOTTOM chip. Paint bottom-up.
  return kinds.map((k, i) =>
    chip(`${key}-${i}`, k, cx + (jitter[i % Math.max(1, jitter.length)] ?? 0), baseY - i * h, rx, h, 0.36, ((i * 37) % 11) * 0.19),
  );
}

function chipDefs(): ReactNode {
  return (
    <defs>
      {(Object.keys(CHIPS) as ChipKind[]).map((k) => {
        const c = CHIPS[k];
        return [
          <linearGradient key={`s-${k}`} id={`side-${k}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={c.side} />
            <stop offset="38%" stopColor={c.sideHi} />
            <stop offset="62%" stopColor={c.sideHi} />
            <stop offset="100%" stopColor={c.side} />
          </linearGradient>,
          <linearGradient key={`f-${k}`} id={`face-${k}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={c.faceHi} />
            <stop offset="70%" stopColor={c.face} />
          </linearGradient>,
        ];
      })}
      <radialGradient id="floorGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#39FF14" stopOpacity="0.55" />
        <stop offset="45%" stopColor="#39FF14" stopOpacity="0.18" />
        <stop offset="100%" stopColor="#39FF14" stopOpacity="0" />
      </radialGradient>
      <filter id="blur6" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="6" />
      </filter>
      <filter id="blur2" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.2" />
      </filter>
    </defs>
  );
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
        boxShadow: "0 40px 70px rgba(0,0,0,0.65), 0 0 50px rgba(57,255,20,0.22)",
        transform: `rotate(${rotate}deg)`,
      }}
    >
      <CardIndex rank={rank} suit={suit} ink={ink} w={w} />
      <Suit d={suit} size={Math.round(w * 0.5)} color={ink} />
      <CardIndex rank={rank} suit={suit} ink={ink} w={w} flip />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Brand bits
// ---------------------------------------------------------------------------

/** The NavBar logo: dark chip, neon→cyan rim, 8 edge dashes, spade pip. */
function Logo({ size }: { size: number }) {
  const navSpade =
    "M20 12 C 16 16, 14 18, 14 21 C 14 23, 16 24, 18 23 C 17.5 25, 17 26, 16 27 H 24 C 23 26, 22.5 25, 22 23 C 24 24, 26 23, 26 21 C 26 18, 24 16, 20 12 Z";
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: size, boxShadow: "0 0 28px rgba(57,255,20,0.55)" }}>
      <svg width={size} height={size} viewBox="0 0 40 40">
        <defs>
          <linearGradient id="lr" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#39FF14" />
            <stop offset="100%" stopColor="#00e5ff" />
          </linearGradient>
          <linearGradient id="lf" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1a1f29" />
            <stop offset="100%" stopColor="#0E1117" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="18" fill="url(#lf)" stroke="url(#lr)" strokeWidth="2" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <rect key={deg} x="19" y="2" width="2" height="4.5" rx="0.5" fill="#39FF14" transform={`rotate(${deg} 20 20)`} />
        ))}
        <circle cx="20" cy="20" r="11" fill="none" stroke="url(#lr)" strokeWidth="1" opacity="0.55" />
        <path d={navSpade} fill="#39FF14" />
      </svg>
    </div>
  );
}

function BrandBar({ right }: { right: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
        <Logo size={58} />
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
      <div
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
      </div>
    </div>
  );
}

function VotesPill({ size = 1 }: { size?: number }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14 * size,
        padding: `${16 * size}px ${30 * size}px`,
        borderRadius: 999,
        background: "linear-gradient(90deg, #39FF14 0%, #7DFF5A 100%)",
        boxShadow: "0 0 30px rgba(57,255,20,0.6), 0 0 80px rgba(57,255,20,0.3)",
        color: C.ink,
      }}
    >
      <div style={{ display: "flex", fontSize: 34 * size, fontWeight: 900, letterSpacing: -0.5 }}>4+ votes</div>
      <div style={{ display: "flex", width: 8 * size, height: 8 * size, borderRadius: 8, background: C.ink }} />
      <div style={{ display: "flex", fontSize: 34 * size, fontWeight: 900, letterSpacing: -0.5 }}>game on</div>
    </div>
  );
}

function Footer() {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%" }}>
      <div
        style={{
          display: "flex",
          height: 2,
          width: "100%",
          backgroundImage: "linear-gradient(90deg, rgba(57,255,20,0) 0%, rgba(57,255,20,0.7) 30%, rgba(34,211,238,0.7) 70%, rgba(34,211,238,0) 100%)",
        }}
      />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 26 }}>
        <div style={{ display: "flex", fontSize: 30, fontWeight: 800, letterSpacing: -0.5, color: C.text }}>Poker I barely know her</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Suit d={SPADE} size={24} color={C.text} />
          <Suit d={HEART} size={24} color="#FF4D6D" />
          <Suit d={CLUB} size={24} color={C.text} />
          <Suit d={DIAMOND} size={24} color="#FF4D6D" />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Background
// ---------------------------------------------------------------------------

function Backdrop() {
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, display: "flex" }}>
      {/* colour glows */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: W,
          height: H,
          backgroundImage: [
            "radial-gradient(circle at 50% 30%, rgba(57,255,20,0.26) 0%, rgba(57,255,20,0) 42%)",
            "radial-gradient(circle at 0% 0%, rgba(57,255,20,0.20) 0%, rgba(57,255,20,0) 40%)",
            "radial-gradient(circle at 100% 85%, rgba(34,211,238,0.24) 0%, rgba(34,211,238,0) 45%)",
            "radial-gradient(circle at 10% 100%, rgba(34,211,238,0.10) 0%, rgba(34,211,238,0) 35%)",
          ].join(", "),
        }}
      />
      {/* felt dot texture */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: W,
          height: H,
          backgroundImage: "radial-gradient(circle at 50% 50%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.07) 18%, rgba(255,255,255,0) 22%)",
          backgroundSize: "18px 18px",
        }}
      />
      {/* diagonal light streaks */}
      {[
        { top: 120, o: 0.07, h: 180 },
        { top: 520, o: 0.05, h: 90 },
        { top: 860, o: 0.04, h: 240 },
      ].map((s, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: -400,
            top: s.top,
            width: 1900,
            height: s.h,
            transform: "rotate(-24deg)",
            backgroundImage: `linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,${s.o}) 50%, rgba(255,255,255,0) 100%)`,
          }}
        />
      ))}
      {/* vignette */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: W,
          height: H,
          backgroundImage: "radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)",
        }}
      />
      {/* inner frame */}
      <div
        style={{
          position: "absolute",
          left: 28,
          top: 28,
          width: W - 56,
          height: H - 56,
          borderRadius: 36,
          border: "1.5px solid rgba(255,255,255,0.09)",
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hero art: fanned A♠ K♥ behind isometric chip stacks
// ---------------------------------------------------------------------------

function HeroArt({ width, height, scale = 1 }: { width: number; height: number; scale?: number }) {
  const s = scale;
  const cx = width / 2;
  const cardW = 230 * s;
  const floorY = height - 70 * s;
  const rx = 84 * s;
  const h = 15 * s;
  // keep the floating chips inside the art box
  const fx = (x: number, r: number) => Math.max(r + 10, Math.min(width - r - 10, x));
  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      {/* floating background chips (blurred = depth) */}
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: 0, top: 0 }}>
        {chipDefs()}
        <g filter="url(#blur6)" opacity={0.55}>
          {chip("fb1", "cyan", fx(cx - 330 * s, 40 * s), 70 * s, 40 * s, 8 * s, 0.7)}
          {chip("fb2", "green", fx(cx + 350 * s, 34 * s), 140 * s, 34 * s, 7 * s, 0.55)}
        </g>
        <g filter="url(#blur2)" opacity={0.85}>
          {chip("fb3", "white", fx(cx + 280 * s, 30 * s), 40 * s, 30 * s, 6 * s, 0.8)}
          {chip("fb4", "black", fx(cx - 380 * s, 28 * s), 250 * s, 28 * s, 6 * s, 0.6)}
        </g>
      </svg>
      <Card rank="A" suit={SPADE} red={false} w={cardW} rotate={-14} left={cx - cardW - 20 * s} top={10 * s} />
      <Card rank="K" suit={HEART} red w={cardW} rotate={11} left={cx + 10 * s} top={24 * s} />
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: 0, top: 0 }}>
        {chipDefs()}
        <ellipse cx={cx} cy={floorY + 20 * s} rx={Math.min(400 * s, width / 2 - 4)} ry={Math.min(90 * s, height - floorY - 24 * s)} fill="url(#floorGlow)" />
        <ellipse cx={cx} cy={floorY + 22 * s} rx={280 * s} ry={34 * s} fill="rgba(0,0,0,0.5)" filter="url(#blur6)" />
        {stack("L", ["black", "black", "black", "black", "black", "black", "black", "black", "black"], cx - 182 * s, floorY - 18 * s, rx, h, [0, 2, -1, 1, -2, 0, 2, -1, 1])}
        {stack("R", ["white", "white", "white", "white", "white", "white", "white", "white", "white", "white", "white"], cx + 168 * s, floorY - 26 * s, rx, h, [0, -2, 1, 2, -1, 0, 1, -2, 2, 0, -1])}
        {stack("M", ["green", "green", "green", "green", "green", "green"], cx - 5 * s, floorY + 8 * s, rx * 1.05, h, [0, 1, -2, 1, 0, -1])}
        {chip("loose", "cyan", Math.min(cx + 300 * s, width - rx * 0.85 - 6), floorY + 22 * s, rx * 0.8, h, 0.36, 1.1)}
      </svg>
    </div>
  );
}

/** Variant B key art: just the fanned A♠ K♥ on a soft neon glow, no chips. */
function CardsArt({ width, height }: { width: number; height: number }) {
  const cardW = Math.round(width * 0.5);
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

// ---------------------------------------------------------------------------
// Headline
// ---------------------------------------------------------------------------

function Headline({ size, align = "center" }: { size: number; align?: "center" | "flex-start" }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align }}>
      <div style={{ display: "flex", fontSize: size, fontWeight: 900, letterSpacing: -size * 0.045, lineHeight: 0.86, color: "transparent", backgroundImage: "linear-gradient(180deg, #FFFFFF 0%, #FFFFFF 45%, #C9CED8 100%)", backgroundClip: "text" }}>
        POKER
      </div>
      <div
        style={{
          display: "flex",
          fontSize: size,
          fontWeight: 900,
          letterSpacing: -size * 0.045,
          lineHeight: 0.86,
          color: C.neon,
          textShadow: "0 0 24px rgba(57,255,20,0.75), 0 0 70px rgba(57,255,20,0.45)",
        }}
      >
        NIGHT
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Variant B tiles
// ---------------------------------------------------------------------------

type DateTile = { day: string; date: string; mon: string; yes: number; confirmed?: boolean };
const MIN = 4;

const SAMPLE: DateTile[] = [
  { day: "FRI", date: "11", mon: "DEC", yes: 1 },
  { day: "SAT", date: "12", mon: "DEC", yes: 3 },
  { day: "FRI", date: "18", mon: "DEC", yes: 4 },
  { day: "SAT", date: "19", mon: "DEC", yes: 0 },
];

function VoteRing({ yes, size, color, lit }: { yes: number; size: number; color: string; lit: boolean }) {
  // Four arc segments: one per vote needed.
  const r = 42;
  const segs = MIN;
  const gapDeg = 14;
  const arcs: ReactNode[] = [];
  for (let i = 0; i < segs; i++) {
    const a1 = ((-90 + (360 / segs) * i + gapDeg / 2) * Math.PI) / 180;
    const a2 = ((-90 + (360 / segs) * (i + 1) - gapDeg / 2) * Math.PI) / 180;
    const p1 = [50 + r * Math.cos(a1), 50 + r * Math.sin(a1)];
    const p2 = [50 + r * Math.cos(a2), 50 + r * Math.sin(a2)];
    const on = i < yes;
    arcs.push(
      <path
        key={i}
        d={`M${f(p1[0])} ${f(p1[1])} A${r} ${r} 0 0 1 ${f(p2[0])} ${f(p2[1])}`}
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
      <div style={{ display: "flex", alignItems: "baseline" }}>
        <div style={{ display: "flex", fontSize: size * 0.34, fontWeight: 900, color: yes > 0 ? C.text : C.faint, letterSpacing: -1 }}>{yes}</div>
        <div style={{ display: "flex", fontSize: size * 0.17, fontWeight: 600, color: C.faint, marginLeft: 2 }}>/{MIN}</div>
      </div>
    </div>
  );
}

function Tile({ t, w }: { t: DateTile; w: number }) {
  const gameOn = t.yes >= MIN && !t.confirmed;
  const confirmed = !!t.confirmed;
  const accent = confirmed || gameOn ? C.neon : C.cyan;
  const need = Math.max(0, MIN - t.yes);
  const label = confirmed ? "CONFIRMED" : gameOn ? "GAME ON" : t.yes === 0 ? "BE FIRST" : `${need} MORE`;
  const bg = confirmed
    ? "linear-gradient(165deg, #39FF14 0%, #22D3A0 100%)"
    : gameOn
      ? "linear-gradient(165deg, rgba(57,255,20,0.26) 0%, rgba(57,255,20,0.06) 60%, rgba(255,255,255,0.03) 100%)"
      : "linear-gradient(165deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 100%)";
  const ink = confirmed ? C.ink : C.text;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: w,
        height: 436,
        paddingTop: 30,
        borderRadius: 30,
        backgroundImage: bg,
        border: confirmed ? "2px solid rgba(255,255,255,0.6)" : gameOn ? "2px solid rgba(57,255,20,0.85)" : "1.5px solid rgba(255,255,255,0.14)",
        boxShadow:
          confirmed || gameOn
            ? "0 0 40px rgba(57,255,20,0.45), 0 20px 50px rgba(0,0,0,0.5)"
            : "0 20px 50px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", fontFamily: "Geist Mono", fontSize: 22, fontWeight: 700, letterSpacing: 5, color: confirmed ? C.ink : gameOn ? C.neon : C.muted }}>
        {t.day}
      </div>
      <div style={{ display: "flex", fontSize: 92, fontWeight: 900, letterSpacing: -4, lineHeight: 1, marginTop: 6, color: ink }}>{t.date}</div>
      <div style={{ display: "flex", fontFamily: "Geist Mono", fontSize: 18, fontWeight: 500, letterSpacing: 5, color: confirmed ? "rgba(14,17,23,0.7)" : C.faint, marginTop: 4 }}>
        {t.mon}
      </div>
      <div style={{ display: "flex", marginTop: 18 }}>
        {confirmed ? (
          <div style={{ display: "flex", width: 138, height: 138, borderRadius: 138, background: C.ink, alignItems: "center", justifyContent: "center" }}>
            <svg width={54} height={54} viewBox="0 0 24 24">
              <path d="M4 12.5 L9.5 18 L20 6.5" fill="none" stroke="#39FF14" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        ) : (
          <VoteRing yes={Math.min(t.yes, MIN)} size={138} color={accent} lit={gameOn} />
        )}
      </div>
      <div
        style={{
          display: "flex",
          marginTop: 16,
          fontSize: 19,
          fontWeight: 800,
          letterSpacing: 2.5,
          padding: "7px 16px",
          borderRadius: 999,
          color: confirmed ? C.neon : gameOn ? C.ink : C.muted,
          background: confirmed ? C.ink : gameOn ? C.neon : "rgba(255,255,255,0.06)",
          boxShadow: gameOn ? "0 0 22px rgba(57,255,20,0.7)" : "0 0 0 rgba(0,0,0,0)",
        }}
      >
        {label}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Posters
// ---------------------------------------------------------------------------

function Shell({ children }: { children: ReactNode }) {
  return (
    <div style={{ width: W, height: H, display: "flex", position: "relative", background: C.bg, color: C.text, fontFamily: "Geist" }}>
      <Backdrop />
      <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, display: "flex", flexDirection: "column", padding: PAD }}>{children}</div>
    </div>
  );
}

function PosterA() {
  const inner = W - PAD * 2;
  return (
    <Shell>
      <BrandBar right="HOME GAME" />
      <div style={{ display: "flex", justifyContent: "center", marginTop: 26 }}>
        <HeroArt width={inner} height={450} scale={0.9} />
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: -18 }}>
        <Headline size={224} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 30 }}>
        <div style={{ display: "flex", fontSize: 50, fontWeight: 600, letterSpacing: -1, color: C.text }}>Get your votes in</div>
        <div style={{ display: "flex", marginTop: 24 }}>
          <VotesPill />
        </div>
      </div>
      <div style={{ display: "flex", flex: 1 }} />
      <Footer />
    </Shell>
  );
}

function PosterB({ tiles }: { tiles: DateTile[] }) {
  const inner = W - PAD * 2;
  const gap = 18;
  const tileW = Math.floor((inner - gap * 3) / 4);
  return (
    <Shell>
      <BrandBar right="DATE POLL" />
      <div style={{ display: "flex", flex: 1 }} />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Headline size={184} align="flex-start" />
          <div style={{ display: "flex", fontSize: 46, fontWeight: 600, letterSpacing: -1, color: C.text, marginTop: 28 }}>Get your votes in</div>
        </div>
        <div style={{ display: "flex", width: 300, height: 400 }}>
          <CardsArt width={300} height={400} />
        </div>
      </div>
      <div style={{ display: "flex", flex: 1 }} />
      <div style={{ display: "flex", alignItems: "center" }}>
        <VotesPill size={0.78} />
      </div>
      <div style={{ display: "flex", gap, marginTop: 28 }}>
        {tiles.map((t) => (
          <Tile key={t.date} t={t} w={tileW} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 34, fontSize: 28, fontWeight: 600, color: C.muted }}>
        Tap the dates you can make in the app
      </div>
    </Shell>
  );
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const variant = url.searchParams.get("variant") === "b" ? "b" : "a";
  const fonts = await loadFonts();
  const tiles = SAMPLE.map((t) => (url.searchParams.get("confirmed") === "1" && t.yes >= MIN ? { ...t, confirmed: true } : t));
  return new ImageResponse(variant === "b" ? <PosterB tiles={tiles} /> : <PosterA />, {
    width: W,
    height: H,
    ...(fonts.length ? { fonts } : {}),
    headers: { "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=86400" },
  });
}
