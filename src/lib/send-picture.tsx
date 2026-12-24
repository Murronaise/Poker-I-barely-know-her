// The pictures people send to WhatsApp: the vote, a night's winners, its
// results and the year's podium. Each is a ready-made 3D scene with today's
// words and faces on top. The scenes were made with ComfyUI and already have
// their fades and shadows in them, so the server only has to add the words.
//
// It has to be quick: a phone only opens its share sheet within a few seconds of
// the tap. Every <svg>, blur and shadow makes the server repaint the whole
// picture (poll-poster-ui.tsx says more), so each picture has one <svg>, for
// everything that isn't words or photos.

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CSSProperties, ReactNode } from "react";
import { initials } from "./og";
import { NO_MASK, POSTER_COLORS as C, logo } from "./poll-poster-ui";

export const SEND_BG = "#05070a";
export const GOLD = "#FFD54A";
const EDGE = 56;

/** The pages use WebP files, which can't be drawn here. */
const ART_DIR = path.join(process.cwd(), "src/lib/share-pictures");
const ART = {
  vote: { file: "send-vote.jpg", w: 1080, h: 1350 },
  winner: { file: "send-winner.jpg", w: 1080, h: 1350 },
  results: { file: "send-results.jpg", w: 1080, h: 1350 },
  podium: { file: "send-podium.jpg", w: 1080, h: 1350 },
  link: { file: "send-link.jpg", w: 1200, h: 630 },
  dish: { file: "send-dish.png", w: 522, h: 380 },
  crown: { file: "send-crown.png", w: 250, h: 237 },
} as const;
export type ArtName = keyof typeof ART;
type Art = { src: string | null; w: number; h: number };

const kept = new Map<ArtName, Promise<Art>>();
/** One of the scenes or things, read once. The words still go out if it can't be. */
export function sendArt(name: ArtName): Promise<Art> {
  const { file, w, h } = ART[name];
  let art = kept.get(name);
  if (!art) {
    art = readFile(path.join(ART_DIR, file)).then(
      (data) => ({ src: `data:image/${file.endsWith("png") ? "png" : "jpeg"};base64,${data.toString("base64")}`, w, h }),
      (err) => {
        console.warn(`[send-picture] no ${file}:`, err);
        kept.delete(name);
        return { src: null, w, h };
      },
    );
    kept.set(name, art);
  }
  return art;
}

/** A picture laid on the page, `w` across. */
export function Thing({ art, left, top, w }: { art: Art; left: number; top: number; w: number }) {
  if (!art.src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={art.src} width={w} height={Math.round((w * art.h) / art.w)} alt="" style={{ position: "absolute", left, top }} />
  );
}

/** The whole page: its scene, the drawing on top of that, then the words. `drawing` goes inside the one <svg>. */
export function SendPage({ scene, w = 1080, h = 1350, right, drawing, children }: { scene: Art; w?: number; h?: number; right?: string; drawing?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, background: SEND_BG, color: C.text, fontFamily: "Geist" }}>
      <Thing art={scene} left={0} top={0} w={scene.w} />
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ position: "absolute", left: 0, top: 0, transform: NO_MASK }}>
        {logo(EDGE, 43)}
        {drawing}
      </svg>
      <Words left={EDGE + 74} top={43} h={58} size={32} weight={800} style={{ letterSpacing: -0.5 }}>Poker Tracker</Words>
      {right ? <Words right={EDGE} top={43} h={58} size={30} weight={600} color="rgba(255,255,255,0.85)">{right}</Words> : null}
      {children}
    </div>
  );
}

/** A long full name as "Bartholomew F", so it can be big enough to read. */
export function brief(name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/);
  return name.trim().length <= 14 || rest.length === 0 ? name.trim() : `${first} ${rest[rest.length - 1][0]}`;
}

type WordsProps = {
  children: ReactNode;
  size: number;
  /** From the left, or from the right, or neither to go across the middle. */
  left?: number;
  right?: number;
  top: number;
  /** Centred up and down in this. */
  h?: number;
  /** Centred across this, from `left`. A long name ends in dots. */
  w?: number;
  weight?: number;
  color?: string;
  style?: CSSProperties;
};

/** One line of words, exactly where it's told. */
export function Words({ children, size, left, right, top, h, w, weight = 900, color, style }: WordsProps) {
  const across = left === undefined && right === undefined;
  return (
    <div
      style={{
        display: "flex",
        position: "absolute",
        top,
        // An undefined style stops the whole picture being drawn, so each is only there if it's set.
        ...(across ? { left: 0, right: 0, justifyContent: "center" } : left === undefined ? { right } : { left }),
        ...(h ? { height: h, alignItems: "center" } : {}),
        ...(w ? { width: w, justifyContent: "center" } : {}),
        fontSize: size,
        fontWeight: weight,
        ...(color ? { color } : {}),
        lineHeight: 1.1,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {w && typeof children === "string" ? <div style={{ display: "block", maxWidth: w, overflow: "hidden", textOverflow: "ellipsis" }}>{children}</div> : children}
    </div>
  );
}

/** Two words on one line: white, then lit up. */
export function Title({ words: [plain, lit], size, top, color = C.neon }: { words: [string, string]; size: number; top: number; color?: string }) {
  const light = color === GOLD ? "245,179,1" : "57,255,20";
  return (
    <Words size={size} top={top} style={{ letterSpacing: -size * 0.045, lineHeight: 1, gap: size * 0.2 }}>
      <div style={{ display: "flex" }}>{plain}</div>
      <div style={{ display: "flex", position: "relative" }}>
        <div
          style={{
            position: "absolute",
            left: -size * 0.3,
            right: -size * 0.3,
            top: -size * 0.25,
            bottom: -size * 0.25,
            backgroundImage: `radial-gradient(ellipse at 50% 50%, rgba(${light},0.3) 0%, rgba(${light},0.2) 38%, rgba(${light},0) 70%)`,
          }}
        />
        <div style={{ display: "flex", position: "relative", color }}>{lit}</div>
      </div>
    </Words>
  );
}

/** A round photo, or initials, with a coloured ring. */
export function Face({ name, src, size, ring, left, top }: { name: string; src: string | null | undefined; size: number; ring: string; left?: number; top?: number }) {
  const edge = Math.max(3, Math.round(size / 40));
  const inner = size - edge * 2;
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: size, padding: edge, background: ring, ...(left === undefined ? {} : { position: "absolute", left, top }) }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} width={inner} height={inner} alt="" style={{ borderRadius: inner, objectFit: "cover" }} />
      ) : (
        <div style={{ display: "flex", width: inner, height: inner, borderRadius: inner, alignItems: "center", justifyContent: "center", background: "linear-gradient(140deg, #2A3342 0%, #12161E 100%)", fontSize: Math.round(inner * 0.38), fontWeight: 900 }}>
          {initials(name)}
        </div>
      )}
    </div>
  );
}
