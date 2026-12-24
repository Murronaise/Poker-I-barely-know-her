// Photos from a night: the rules both sides share. The server's half is
// src/app/api/games/[id]/photos, the page's is src/components/NightPhotos.tsx.

export const PHOTO_BUCKET = "game-photos";
export const MOST_PHOTOS = 40;
/** The longest side, in pixels: the picture itself, and the small one in the grid. */
export const FULL_SIDE = 1600;
export const SMALL_SIDE = 480;
/** Far more than either ever comes to, once shrunk. */
export const MAX_BYTES = 2_000_000;

export type NightPhoto = {
  id: number;
  url: string;
  small: string;
  width: number;
  height: number;
  /** Whoever's looking may remove it: it's theirs, or they're a host. */
  mine: boolean;
};

export const smallPath = (path: string): string => path.replace(/(\.\w+)$/, "-small$1");

/** The size to shrink to. Never makes a picture bigger. */
export function fitWithin(width: number, height: number, side: number): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** What a file really is, from how it starts, whatever it says it is. */
export function pictureType(bytes: Uint8Array): "image/jpeg" | "image/webp" | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const word = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  return bytes.length > 12 && word(0) === "RIFF" && word(8) === "WEBP" ? "image/webp" : null;
}

/**
 * Shrink a picture and make it again from scratch. Phones write where a photo was
 * taken inside the file, and that doesn't survive this, so a picture this can't
 * read is refused, never sent as it is.
 */
export async function remakePicture(file: Blob, side: number): Promise<{ blob: Blob; width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, side);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.82));
    if (!blob) throw new Error("couldn't write the picture");
    return { blob, width, height };
  } finally {
    bitmap.close();
  }
}
