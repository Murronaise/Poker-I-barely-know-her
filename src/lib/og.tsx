// Shared pieces for the Open Graph / Twitter card images (the
// `opengraph-image.tsx` / `twitter-image.tsx` routes). These are what
// WhatsApp, iMessage etc. show when someone pastes a link.
//
// Everything here runs on the server inside an ImageResponse (Satori):
// flexbox only, inline styles only, every <div> with more than one child
// needs `display: flex`.

import type { ReactNode } from "react";
import { formatMoney } from "./money";
import { loadLocalFonts, type LoadedFont } from "./local-fonts";
import { BrandBar, CardsArt, Headline, PosterShell, fit } from "./poll-poster-ui";

export const OG_SIZE = { width: 1200, height: 630 };
/** 4:5, the tallest picture WhatsApp shows whole. For the ones people send. */
export const TALL_SIZE = { width: 1080, height: 1350 };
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
// default, so the weights used are loaded from the vendored local files
// (src/lib/local-fonts.ts) instead of fetching from Google at request time.
// Read once per server instance and kept in a module-level promise.
// If the read fails we pass no fonts and the image still renders in the
// bundled Geist Regular.

type OgFont = LoadedFont;

let fontsPromise: Promise<OgFont[]> | null = null;

export async function loadOgFonts(): Promise<OgFont[]> {
  if (!fontsPromise) {
    fontsPromise = loadLocalFonts([
      { family: "Geist", weights: [400, 800, 900] },
      { family: "Geist Mono", weights: [700] },
    ]).catch((err) => {
      console.warn("[og] font load failed, using default font:", err);
      fontsPromise = null; // retry on the next request
      return [];
    });
  }
  return fontsPromise;
}

async function fetchWithTimeout(url: string, ms: number, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "force-cache" });
  } finally {
    clearTimeout(t);
  }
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
/** For a photo drawn big, like the winner's. */
export const WINNER_PX = 320;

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

export async function loadAvatar(url: string | null | undefined, px = AVATAR_PX): Promise<string | null> {
  if (!url) return null;
  const marker = "/storage/v1/object/public/";
  if (url.includes(marker)) {
    const resized =
      url.replace(marker, "/storage/v1/render/image/public/") +
      `?width=${px}&height=${px}&resize=cover&quality=80`;
    const small = await tryFetchImage(resized);
    if (small) return small;
  }
  return tryFetchImage(url);
}

/** name → avatar data URL (or null), fetched in parallel. */
export async function loadAvatars(
  rows: { name: string; avatar_url: string | null }[],
  names: string[],
  px?: number,
): Promise<Record<string, string | null>> {
  const byName = new Map(rows.map((r) => [r.name.toLowerCase(), r.avatar_url]));
  const entries = await Promise.all(
    names.map(async (n) => [n, await loadAvatar(byName.get(n.toLowerCase()), px)] as const),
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
  return formatMoney(n, { signed: sign });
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

/** Space round the edge, and what's left across for the card itself. */
const PAD = { wide: 44, tall: 66 };
export const WIDE_INNER = OG_SIZE.width - PAD.wide * 2;
export const TALL_INNER = TALL_SIZE.width - PAD.tall * 2;

/** The page every card sits on, with the logo along the top: the same one the posters use. */
export function OgFrame({ eyebrow, tall = false, children }: { eyebrow?: string; tall?: boolean; children: ReactNode }) {
  const { width, height } = tall ? TALL_SIZE : OG_SIZE;
  return (
    <PosterShell w={width} h={height} pad={tall ? PAD.tall : PAD.wide} frameInset={tall ? 28 : 18}>
      <BrandBar right={eyebrow?.toUpperCase()} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", marginTop: tall ? 34 : 24 }}>{children}</div>
    </PosterShell>
  );
}

const TILE_GAP = 18;

/** A row of glass tiles right across a card. Every value is shrunk to stay on one line. */
export function StatTiles({ tiles }: { tiles: { label: string; value: string; color?: string }[] }) {
  const w = Math.floor((WIDE_INNER - TILE_GAP * (tiles.length - 1)) / tiles.length);
  return (
    <div style={{ display: "flex", gap: TILE_GAP, marginTop: "auto" }}>
      {tiles.map((t) => (
        <div
          key={t.label}
          style={{
            width: w,
            display: "flex",
            flexDirection: "column",
            padding: "16px 24px 18px",
            borderRadius: 26,
            background: OG.glass,
            border: `2px solid ${OG.border}`,
          }}
        >
          <div style={{ display: "flex", fontSize: 24, color: "rgba(250,250,250,0.7)", fontWeight: 800 }}>{t.label}</div>
          <div
            style={{
              display: "flex",
              fontSize: fit(t.value, w - 52, 54, 0.6),
              fontWeight: 900,
              color: t.color ?? OG.text,
              letterSpacing: -1.5,
              lineHeight: 1.15,
              whiteSpace: "nowrap",
            }}
          >
            {t.value}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The site's own card, and the one shown when a page's data is missing. */
export function DefaultCard({ tall = false }: { tall?: boolean }) {
  const size = tall ? 118 : 108;
  return (
    <OgFrame tall={tall}>
      <div style={{ display: "flex", flex: 1, flexDirection: tall ? "column" : "row", alignItems: "center", justifyContent: tall ? "center" : "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Headline size={size} align="flex-start" top="Poker? I barely" bottom="know her." />
          <div style={{ display: "flex", fontSize: 32, color: "rgba(250,250,250,0.75)", marginTop: 34 }}>
            Game nights, results and leaderboards
          </div>
        </div>
        <CardsArt width={330} height={330} cardW={164} />
      </div>
    </OgFrame>
  );
}
