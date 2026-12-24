// The awards picture people share to WhatsApp, for a year or for a quarter: a
// card for each award with its 3D picture, in the same look as the other posters
// (poll-poster-ui.tsx, which also has the rules for drawing on the server).
//
// It has to be quick: a phone only opens its share sheet within a few seconds of
// the tap, and the live server is several times slower than a good computer.
// Blurs, `overflow: hidden` and CSS gradients each make the server repaint the
// whole picture, so everything that isn't words or pictures is one <svg>.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { AWARD_LOOKS, splitStat } from "@/lib/award-looks";
import type { Award } from "@/lib/awards";
import { NEON } from "@/lib/neon";
import { Avatar, loadAvatars, ogOptions } from "@/lib/og";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchPlayerRows } from "@/lib/og-data";
import { picture, type PictureName } from "@/lib/pictures";
import { BrandBar, NO_MASK, POSTER_COLORS, fit, loadPosterFonts, logo } from "@/lib/poll-poster-ui";

const W = 1080;
const PAD = 66;
const INNER = W - PAD * 2;
const GAP = 18;
/** The logo, the heading and the space around them. */
const HEADING = 134;
const TOP = PAD + 58 + 24 + HEADING + 24;

/** How tall a card is across the whole width, and one of a pair. */
const WIDE = 302;
const HALF = 208;
/** All the rows together, so a full picture is 4:5, the tallest WhatsApp shows whole. */
const MOST = 980;

/**
 * The awards in rows. The first goes right across, then pairs. An even number
 * would leave a gap, so the first two go across, or with eight, none do and the
 * first pair is taller.
 */
export function posterRows<T>(awards: T[]): { awards: T[]; h: number }[] {
  const across = awards.length % 2 === 1 ? 1 : awards.length <= 6 ? 2 : 0;
  const rows = awards.slice(0, across).map((a) => ({ awards: [a], h: WIDE }));
  for (let i = across; i < awards.length; i += 2) {
    rows.push({ awards: awards.slice(i, i + 2), h: i === 0 ? HALF * 1.3 : HALF });
  }
  const room = MOST - (rows.length - 1) * GAP;
  const squeeze = Math.min(1, room / rows.reduce((sum, r) => sum + r.h, 0));
  return rows.map((r) => ({ ...r, h: Math.floor(r.h * squeeze) }));
}

const SIZES = {
  wide: { pad: 34, title: 34, photo: 104, name: 68, number: 78, unit: 46, room: 500, art: [420, 0.97], right: 26 },
  half: { pad: 24, title: 27, photo: 58, name: 40, number: 46, unit: 30, room: 222, art: [186, 0.86], right: 4 },
} as const;

/** Where everything on one card goes. */
function planCard(award: Award, x: number, y: number, w: number, h: number) {
  const wide = w === INNER;
  const s = SIZES[wide ? "wide" : "half"];
  // Rows get squeezed to fit, and the first pair of eight is taller.
  const grow = h / (wide ? WIDE : HALF);
  const tall = !wide && grow > 1;
  const { number, unit } = splitStat(award.stat);
  const title = s.title * Math.min(grow, 1.1);
  const photo = Math.round(s.photo * grow);
  const name = fit(award.player, s.room, s.name * grow);
  const digits = fit(number, s.room, s.number * grow);
  const small = s.unit * Math.min(grow, 1.1);

  // The picture, as big as its box allows, against the right-hand side.
  const { picture: file, colour } = AWARD_LOOKS[award.id];
  const size = picture(file);
  const scale = Math.min((s.art[0] * grow) / size.width, ((tall ? 0.72 : s.art[1]) * h) / size.height);
  const art = { w: size.width * scale, h: size.height * scale, left: 0, top: 0 };
  art.left = w - s.right - art.w;
  art.top = tall ? h - art.h - 18 : (h - art.h) / 2;

  return {
    award, x, y, w, h, wide, number, unit, art,
    file, c: NEON[colour], pad: s.pad, sizes: { title, photo, name, digits, small },
  };
}
type Plan = ReturnType<typeof planCard>;

/** Green light from the top, cyan from the bottom corner, the felt's dots, a thin frame, the logo, and the empty cards. */
function Backdrop({ h, cards }: { h: number; cards: Plan[] }) {
  const glows = cards.map((card) => {
    const cx = card.x + card.w * (card.wide ? 0.82 : 0.86);
    return { cx, cy: card.y + card.h * 0.6, r: (cx - card.x) * (card.wide ? 0.47 : 0.61) };
  });
  return (
    <svg width={W} height={h} viewBox={`0 0 ${W} ${h}`} style={{ position: "absolute", left: 0, top: 0, transform: NO_MASK }}>
      <defs>
        <radialGradient id="top" gradientUnits="userSpaceOnUse" cx={194} cy={0} r={743}>
          <stop offset="0" stopColor={POSTER_COLORS.neon} stopOpacity="0.2" />
          <stop offset="1" stopColor={POSTER_COLORS.neon} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="corner" gradientUnits="userSpaceOnUse" cx={W} cy={h} r={761}>
          <stop offset="0" stopColor={POSTER_COLORS.cyan} stopOpacity="0.17" />
          <stop offset="1" stopColor={POSTER_COLORS.cyan} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="logo-glow">
          <stop offset="0.5" stopColor={POSTER_COLORS.neon} stopOpacity="0.3" />
          <stop offset="0.7" stopColor={POSTER_COLORS.neon} stopOpacity="0.12" />
          <stop offset="1" stopColor={POSTER_COLORS.neon} stopOpacity="0" />
        </radialGradient>
        <pattern id="felt" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="11" cy="11" r="1.4" fill="#fff" fillOpacity="0.05" />
        </pattern>
        {cards.map((card, i) => (
          <radialGradient key={card.award.id} id={`card${i}`} gradientUnits="userSpaceOnUse" {...glows[i]}>
            <stop offset="0" stopColor={`rgb(${card.c})`} stopOpacity="0.32" />
            <stop offset="1" stopColor={`rgb(${card.c})`} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <rect width={194 + 743} height={743} fill="url(#top)" />
      <rect x={W - 761} y={h - 761} width={761} height={761} fill="url(#corner)" />
      <rect width={W} height={h} fill="url(#felt)" />
      <rect x={27} y={27} width={W - 54} height={h - 54} rx={43} fill="none" stroke="#fff" strokeOpacity="0.11" strokeWidth={2} />
      <circle cx={PAD + 29} cy={PAD + 29} r={56} fill="url(#logo-glow)" />
      {logo(PAD, PAD)}
      {cards.map(({ award, x, y, w, h, c }, i) => {
        const box = { x: x + 1, y: y + 1, width: w - 2, height: h - 2, rx: 29 };
        return (
          <g key={award.id}>
            <rect {...box} fill="#0e131a" />
            <rect {...box} fill={`url(#card${i})`} stroke={`rgb(${c})`} strokeOpacity="0.55" strokeWidth={2} />
          </g>
        );
      })}
    </svg>
  );
}

function Card({ card, photo, art }: { card: Plan; photo: string | null; art: string | null }) {
  const { award, sizes, c } = card;
  return (
    <div style={{ display: "flex", position: "absolute", left: card.x, top: card.y, width: card.w, height: card.h }}>
      {art ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={art} width={card.art.w} height={card.art.h} alt="" style={{ position: "absolute", left: card.art.left, top: card.art.top }} />
      ) : null}
      {/* The words sit over the picture; a dark outline keeps them easy to read where they meet. */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          position: "relative",
          height: card.h,
          paddingLeft: card.pad,
          WebkitTextStroke: "8px rgba(10,14,20,0.55)",
        }}
      >
        <div
          style={{
            display: "flex",
            fontSize: sizes.title,
            fontWeight: 900,
            lineHeight: 1.1,
            letterSpacing: 1,
            whiteSpace: "nowrap",
            color: `rgb(${c})`,
          }}
        >
          {award.title.toUpperCase()}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: sizes.photo * 0.22, marginTop: card.h * 0.06, marginBottom: card.h * 0.045 }}>
          <Avatar name={award.player} src={photo} size={sizes.photo} ring={`rgb(${c})`} />
          <div style={{ display: "flex", fontSize: sizes.name, fontWeight: 900, lineHeight: 1.1, letterSpacing: -1, whiteSpace: "nowrap" }}>
            {award.player}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", whiteSpace: "nowrap" }}>
          <div
            style={{
              display: "flex",
              fontSize: sizes.digits,
              fontWeight: 900,
              lineHeight: 1,
              letterSpacing: -1,
              color: card.wide ? `rgb(${c})` : POSTER_COLORS.text,
            }}
          >
            {card.number}
          </div>
          {card.unit ? (
            <div
              style={{
                display: "flex",
                marginLeft: 9,
                marginBottom: (sizes.digits - sizes.small) * 0.17,
                fontSize: sizes.small,
                fontWeight: 800,
                lineHeight: 1,
                color: "rgba(255,255,255,0.88)",
              }}
            >
              {card.unit}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// The pages use WebP files, which can't be drawn here, so these are PNG copies.
const PICTURE_DIR = path.join(process.cwd(), "src/lib/share-pictures");

async function loadPicture(name: PictureName): Promise<string | null> {
  try {
    const png = await readFile(path.join(PICTURE_DIR, `${name}.png`));
    return `data:image/png;base64,${png.toString("base64")}`;
  } catch (err) {
    console.warn(`[awards-poster] no picture for ${name}:`, err);
    return null;
  }
}

/** The finished picture. `title` is two words or so: white, then neon ("2026", "Awards"). */
export async function awardsPoster(sb: SupabaseClient, { title, note, awards }: { title: [string, string]; note: string; awards: Award[] }) {
  const cards: Plan[] = [];
  let y = TOP;
  for (const row of posterRows(awards)) {
    const w = row.awards.length === 1 ? INNER : (INNER - GAP) / 2;
    row.awards.forEach((a, i) => cards.push(planCard(a, PAD + i * (w + GAP), y, w, row.h)));
    y += row.h + GAP;
  }
  const height = y - GAP + PAD;

  const [options, fonts, photos, art] = await Promise.all([
    ogOptions(),
    loadPosterFonts(),
    fetchPlayerRows(sb).then((rows) => loadAvatars(rows, awards.map((a) => a.player))),
    Promise.all(cards.map((card) => loadPicture(card.file))),
  ]);
  const words = title.map((t) => t.toUpperCase());
  const size = fit(words.join(" "), INNER, HEADING, 0.63);

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          position: "relative",
          width: W,
          height,
          padding: PAD,
          backgroundColor: "#080b10",
          color: POSTER_COLORS.text,
          fontFamily: "Geist",
        }}
      >
        <Backdrop h={height} cards={cards} />
        <BrandBar right={note.toUpperCase()} />
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: HEADING,
            marginTop: 24,
            gap: size * 0.2,
            fontSize: size,
            fontWeight: 900,
            lineHeight: 1,
            letterSpacing: -size * 0.045,
          }}
        >
          <div style={{ display: "flex" }}>{words[0]}</div>
          <div style={{ display: "flex", position: "relative" }}>
            <div
              style={{
                position: "absolute",
                left: -size * 0.3,
                right: -size * 0.3,
                top: -size * 0.3,
                bottom: -size * 0.3,
                backgroundImage:
                  "radial-gradient(ellipse at 50% 50%, rgba(57,255,20,0.34) 0%, rgba(57,255,20,0.26) 38%, rgba(57,255,20,0) 70%)",
              }}
            />
            <div style={{ display: "flex", position: "relative", color: POSTER_COLORS.neon }}>{words[1]}</div>
          </div>
        </div>
        {cards.map((card, i) => (
          <Card key={card.award.id} card={card} photo={photos[card.award.player]} art={art[i]} />
        ))}
      </div>
    ),
    { ...options, ...(fonts.length ? { fonts } : {}), width: W, height },
  );
}
