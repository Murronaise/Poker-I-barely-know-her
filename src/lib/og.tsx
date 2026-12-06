// Shared pieces for the Open Graph / Twitter card images (the
// `opengraph-image.tsx` / `twitter-image.tsx` routes). These are what
// WhatsApp, iMessage etc. show when someone pastes a link.
//
// Everything here runs on the server inside an ImageResponse (Satori):
// flexbox only, inline styles only, every <div> with more than one child
// needs `display: flex`.

import type { ReactNode } from "react";

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

/** Production origin; used for metadataBase so og:image URLs are absolute. */
export const SITE_URL = "https://poker-i-barely-know-her.vercel.app";

export const OG = {
  bg: "#0E1117",
  neon: "#39FF14",
  cyan: "#22D3EE",
  red: "#FF4D6D",
  gold: "#FACC15",
  text: "#FAFAFA",
  muted: "rgba(250,250,250,0.55)",
  faint: "rgba(250,250,250,0.35)",
  glass: "rgba(255,255,255,0.05)",
  border: "rgba(255,255,255,0.12)",
};

// ---------------------------------------------------------------------------
// Fonts
// ---------------------------------------------------------------------------
// next/og only bundles Geist Regular, and passing `fonts` replaces that
// default, so fetch both weights from Google Fonts (TTF: Satori can't read
// woff2). Cached per server instance. If the fetch fails we pass no fonts and
// the image still renders in the bundled Geist Regular.

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 800; style: "normal" };

let fontsPromise: Promise<OgFont[]> | null = null;

async function fetchWithTimeout(url: string, ms: number, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "force-cache" });
  } finally {
    clearTimeout(t);
  }
}

async function loadGoogleFont(weight: 400 | 800): Promise<ArrayBuffer> {
  const css = await (
    await fetchWithTimeout(`https://fonts.googleapis.com/css2?family=Geist:wght@${weight}`, 2500)
  ).text();
  const match = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/);
  if (!match) throw new Error("no ttf in Google Fonts CSS");
  const res = await fetchWithTimeout(match[1], 2500);
  if (!res.ok) throw new Error(`font ${res.status}`);
  return res.arrayBuffer();
}

export async function loadOgFonts(): Promise<OgFont[]> {
  if (!fontsPromise) {
    fontsPromise = Promise.all([loadGoogleFont(400), loadGoogleFont(800)])
      .then(([regular, black]) => [
        { name: "Geist", data: regular, weight: 400 as const, style: "normal" as const },
        { name: "Geist", data: black, weight: 800 as const, style: "normal" as const },
      ])
      .catch((err) => {
        console.warn("[og] font fetch failed, using default font:", err);
        fontsPromise = null; // retry on the next request
        return [];
      });
  }
  return fontsPromise;
}

/** Options for `new ImageResponse(el, await ogOptions())`. */
export async function ogOptions() {
  const fonts = await loadOgFonts();
  return {
    ...OG_SIZE,
    ...(fonts.length ? { fonts } : {}),
    headers: {
      // Let the CDN keep a copy for a while; the chat apps cache their own.
      "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=86400",
    },
  };
}

// ---------------------------------------------------------------------------
// Avatars
// ---------------------------------------------------------------------------
// Uploaded avatars are 1–2 MB originals, too big to decode inside the image
// budget. Ask Supabase Storage for a small resized copy first; if that isn't
// available fall back to the original only when it's small and a format
// Satori can draw (png/jpeg); otherwise return null and draw initials.

const AVATAR_MAX_BYTES = 1_500_000;
const AVATAR_PX = 200;

function toDataUrl(buf: ArrayBuffer, type: string): string {
  return `data:${type};base64,${Buffer.from(buf).toString("base64")}`;
}

async function tryFetchImage(url: string): Promise<string | null> {
  try {
    const res = await fetchWithTimeout(url, 2500, { headers: { Accept: "image/png,image/jpeg" } });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0].trim();
    if (type !== "image/png" && type !== "image/jpeg") return null;
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > AVATAR_MAX_BYTES) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > AVATAR_MAX_BYTES) return null;
    return toDataUrl(buf, type);
  } catch {
    return null;
  }
}

export async function loadAvatar(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  const marker = "/storage/v1/object/public/";
  if (url.includes(marker)) {
    const resized =
      url.replace(marker, "/storage/v1/render/image/public/") +
      `?width=${AVATAR_PX}&height=${AVATAR_PX}&resize=cover&quality=80`;
    const small = await tryFetchImage(resized);
    if (small) return small;
  }
  return tryFetchImage(url);
}

/** name → avatar data URL (or null), fetched in parallel. */
export async function loadAvatars(
  rows: { name: string; avatar_url: string | null }[],
  names: string[],
): Promise<Record<string, string | null>> {
  const byName = new Map(rows.map((r) => [r.name.toLowerCase(), r.avatar_url]));
  const entries = await Promise.all(
    names.map(async (n) => [n, await loadAvatar(byName.get(n.toLowerCase()))] as const),
  );
  return Object.fromEntries(entries);
}

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function money(n: number, sign = false): string {
  const abs = Math.abs(n);
  const digits = abs % 1 === 0 ? 0 : 2;
  const s = abs.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (n < 0) return `-£${s}`;
  return `${sign ? "+" : ""}£${s}`;
}

export function netColor(n: number): string {
  return n > 0 ? OG.neon : n < 0 ? OG.red : OG.muted;
}

export function Avatar({
  name,
  src,
  size,
  ring = OG.border,
}: {
  name: string;
  src: string | null | undefined;
  size: number;
  ring?: string;
}) {
  const border = Math.max(2, Math.round(size / 28));
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        width={size}
        height={size}
        alt=""
        style={{ borderRadius: size, border: `${border}px solid ${ring}`, objectFit: "cover" }}
      />
    );
  }
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        border: `${border}px solid ${ring}`,
        background: "linear-gradient(135deg, #1F2937, #111827)",
        color: OG.text,
        fontSize: Math.round(size * 0.38),
        fontWeight: 800,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {initials(name)}
    </div>
  );
}

/** The dark, glowing canvas every card sits on, with the brand bar on top. */
export function OgFrame({ eyebrow, children }: { eyebrow?: string; children: ReactNode }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: OG.bg,
        backgroundImage:
          "radial-gradient(circle at 12% 0%, rgba(57,255,20,0.22), transparent 45%), radial-gradient(circle at 100% 100%, rgba(34,211,238,0.18), transparent 50%)",
        color: OG.text,
        fontFamily: "Geist",
        padding: "48px 60px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 44,
              border: `5px dashed ${OG.neon}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 0 24px rgba(57,255,20,0.6)",
            }}
          >
            <div style={{ width: 14, height: 14, borderRadius: 14, background: OG.neon }} />
          </div>
          <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: -0.5 }}>Poker Tracker</div>
        </div>
        {eyebrow ? (
          <div
            style={{
              display: "flex",
              fontSize: 24,
              fontWeight: 800,
              color: OG.neon,
              textTransform: "uppercase",
              letterSpacing: 3,
              padding: "8px 18px",
              borderRadius: 999,
              border: `2px solid rgba(57,255,20,0.45)`,
              background: "rgba(57,255,20,0.08)",
            }}
          >
            {eyebrow}
          </div>
        ) : null}
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", marginTop: 32 }}>{children}</div>
    </div>
  );
}

/** Small glass stat tile: label over value. */
export function StatTile({ label, value, color = OG.text }: { label: string; value: string; color?: string }) {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        padding: "20px 26px",
        borderRadius: 24,
        background: OG.glass,
        border: `2px solid ${OG.border}`,
      }}
    >
      <div style={{ fontSize: 20, color: OG.muted, textTransform: "uppercase", letterSpacing: 2, fontWeight: 800 }}>
        {label}
      </div>
      <div style={{ fontSize: 46, fontWeight: 800, color, marginTop: 6, letterSpacing: -1 }}>{value}</div>
    </div>
  );
}

// Drawn as little white playing cards: the suit glyphs come from the emoji
// font, and the black spade/club would vanish on a dark tile.
const SUITS = ["♠", "♥", "♣", "♦"];

/** The site-wide branded card; also the fallback when a page's data is missing. */
export function DefaultCard() {
  return (
    <OgFrame>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", gap: 18, marginBottom: 28 }}>
          {SUITS.map((s, i) => (
            <div
              key={s}
              style={{
                width: 76,
                height: 100,
                borderRadius: 12,
                background: "#F5F5F4",
                border: "2px solid rgba(255,255,255,0.6)",
                boxShadow: "0 0 24px rgba(57,255,20,0.25)",
                transform: `rotate(${(i - 1.5) * 5}deg)`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 46,
              }}
            >
              {s}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 92, fontWeight: 800, letterSpacing: -3, lineHeight: 1.02 }}>
          Poker I barely
        </div>
        <div style={{ display: "flex", fontSize: 92, fontWeight: 800, letterSpacing: -3, lineHeight: 1.02, color: OG.neon }}>
          know her.
        </div>
        <div style={{ display: "flex", fontSize: 32, color: OG.muted, marginTop: 28 }}>
          Live games · results · leaderboards · who owes who
        </div>
      </div>
    </OgFrame>
  );
}
