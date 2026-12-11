// Shrinks a profile picture in the browser before it is uploaded, so the
// stored file is ~15-30 KB instead of a 1-2 MB phone photo. Posters, the
// image optimiser and page loads all get lighter. Falls back to the original
// file whenever anything goes wrong (or the picture is a GIF, which could be
// animated, or is already small), so an upload never fails because of this.

const TARGET_SHORT_SIDE = 256;
const MAX_LONG_SIDE = 1024;

/** Output size for a picture of the given size: shorter side 256, longer side capped. Null = leave as is. */
export function shrunkSize(width: number, height: number): { width: number; height: number } | null {
  if (!(width > 0) || !(height > 0)) return null;
  const short = Math.min(width, height);
  if (short <= TARGET_SHORT_SIDE) return null;
  let scale = TARGET_SHORT_SIDE / short;
  if (Math.max(width, height) * scale > MAX_LONG_SIDE) scale = MAX_LONG_SIDE / Math.max(width, height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

export async function shrinkAvatar(file: File): Promise<File> {
  try {
    if (typeof document === "undefined" || typeof createImageBitmap !== "function") return file;
    if (file.type === "image/gif") return file;
    const bitmap = await createImageBitmap(file);
    const size = shrunkSize(bitmap.width, bitmap.height);
    if (!size) {
      bitmap.close();
      return file;
    }
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    // WebP keeps transparency and is small; some browsers silently give PNG instead.
    const blob = await toBlob(canvas, "image/webp", 0.85);
    if (!blob || blob.size === 0 || blob.size >= file.size) return file;
    const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : null;
    if (!ext) return file;
    const base = file.name.replace(/\.[^.]+$/, "") || "avatar";
    return new File([blob], `${base}.${ext}`, { type: blob.type });
  } catch {
    return file;
  }
}
