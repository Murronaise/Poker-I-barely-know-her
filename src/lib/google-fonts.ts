// Runtime Google Fonts loader for the image routes (next/og). Satori can't read
// woff2, and Google Fonts serves TTF to a request without a browser UA.
//
// One CSS request describes every family/weight needed (instead of one per
// weight), then the TTF files download in parallel: 1 + N requests, two round
// trips deep, however many weights there are.

export type FontWeight = 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900;
export type GoogleFontSpec = { family: string; weights: readonly FontWeight[] };
export type LoadedFont = { name: string; data: ArrayBuffer; weight: FontWeight; style: "normal" };

async function fetchTimeout(url: string, ms: number): Promise<Response> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { signal: ctrl.signal, cache: "force-cache" });
  } finally {
    clearTimeout(t);
  }
}

/** The CSS2 URL covering every family/weight in `specs`. */
export function googleFontsCssUrl(specs: readonly GoogleFontSpec[]): string {
  const families = specs.map((s) => `family=${s.family.replace(/ /g, "+")}:wght@${[...s.weights].sort((a, b) => a - b).join(";")}`);
  return `https://fonts.googleapis.com/css2?${families.join("&")}`;
}

/** Pull (family, weight, ttf url) out of a Google Fonts CSS response. */
export function parseGoogleFontsCss(css: string): { family: string; weight: number; url: string }[] {
  const out: { family: string; weight: number; url: string }[] = [];
  const re = /font-family:\s*'([^']+)';[^}]*?font-weight:\s*(\d+);[^}]*?src:\s*url\((.+?)\)\s*format\('(?:opentype|truetype)'\)/g;
  for (let m = re.exec(css); m; m = re.exec(css)) out.push({ family: m[1], weight: Number(m[2]), url: m[3] });
  return out;
}

/** Throws if any requested family/weight can't be fetched. */
export async function fetchGoogleFonts(specs: readonly GoogleFontSpec[], timeoutMs = 3000): Promise<LoadedFont[]> {
  const cssRes = await fetchTimeout(googleFontsCssUrl(specs), timeoutMs);
  if (!cssRes.ok) throw new Error(`fonts css ${cssRes.status}`);
  const faces = parseGoogleFontsCss(await cssRes.text());
  return Promise.all(
    specs.flatMap((spec) =>
      spec.weights.map(async (weight): Promise<LoadedFont> => {
        const face = faces.find((f) => f.family === spec.family && f.weight === weight);
        if (!face) throw new Error(`no ttf for ${spec.family} ${weight}`);
        const res = await fetchTimeout(face.url, timeoutMs);
        if (!res.ok) throw new Error(`font ${res.status}`);
        return { name: spec.family, data: await res.arrayBuffer(), weight, style: "normal" };
      }),
    ),
  );
}
