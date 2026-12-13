// Local Geist font files for next/og image generation (Satori can't read
// woff2, only TTF/OTF). Vendored from the `geist` npm package (OFL-1.1,
// see src/lib/fonts/LICENSE-geist.txt) instead of fetching from Google Fonts
// at request time — removes an external dependency (and its own round trip)
// from every poster/OG-image render, including the first one on a cold start.

import { readFile } from "node:fs/promises";
import path from "node:path";

export type FontWeight = 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900;
export type FontSpec = { family: string; weights: readonly FontWeight[] };
export type LoadedFont = { name: string; data: ArrayBuffer; weight: FontWeight; style: "normal" };

const FONT_DIR = path.join(process.cwd(), "src/lib/fonts");

const FILES: Partial<Record<string, Partial<Record<FontWeight, string>>>> = {
  Geist: {
    400: "Geist-Regular.ttf",
    600: "Geist-SemiBold.ttf",
    800: "Geist-Black.ttf",
    900: "Geist-UltraBlack.ttf",
  },
  "Geist Mono": {
    500: "GeistMono-Medium.ttf",
    700: "GeistMono-Bold.ttf",
  },
};

/** Throws if any requested family/weight has no vendored file. */
export async function loadLocalFonts(specs: readonly FontSpec[]): Promise<LoadedFont[]> {
  return Promise.all(
    specs.flatMap((spec) =>
      spec.weights.map(async (weight): Promise<LoadedFont> => {
        const file = FILES[spec.family]?.[weight];
        if (!file) throw new Error(`no vendored font file for ${spec.family} ${weight}`);
        const buf = await readFile(path.join(FONT_DIR, file));
        return {
          name: spec.family,
          data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
          weight,
          style: "normal",
        };
      }),
    ),
  );
}
