// Crop maths + rendering for the profile-picture cropper.
//
// The crop is stored as a size-independent "view" of the photo:
//   zoom   1 = the largest square that fits the photo, 3 = a third of that
//   cx/cy  the point of the photo (0..1 across / down) shown at the middle
// so the same view looks identical in a 220px dialog and a 120px preview.
// Rendering bakes the visible square into the uploaded file itself, which is
// what lets everyone's devices show the player's chosen framing (the old
// positioner only remembered it in the browser that set it).

export type CropView = { zoom: number; cx: number; cy: number };

export const DEFAULT_CROP: CropView = { zoom: 1, cx: 0.5, cy: 0.5 };
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** Side of the square picture that gets uploaded. Shown at <=128px, so 2x. */
export const CROP_OUTPUT_SIZE = 384;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** The visible square, in photo pixels: top-left corner and side length. */
export function cropRect(
  width: number,
  height: number,
  view: CropView,
): { sx: number; sy: number; side: number } {
  const zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
  const side = Math.min(width, height) / zoom;
  return {
    sx: clamp(view.cx * width - side / 2, 0, Math.max(0, width - side)),
    sy: clamp(view.cy * height - side / 2, 0, Math.max(0, height - side)),
    side,
  };
}

/** Keeps the view valid: zoom in range and the square never leaves the photo. */
export function clampView(width: number, height: number, view: CropView): CropView {
  const zoom = clamp(view.zoom, MIN_ZOOM, MAX_ZOOM);
  const { sx, sy, side } = cropRect(width, height, { ...view, zoom });
  return { zoom, cx: (sx + side / 2) / width, cy: (sy + side / 2) / height };
}

/** Dragging the picture by (dx, dy) screen pixels inside a box `boxSize` wide. */
export function panView(
  width: number,
  height: number,
  view: CropView,
  dx: number,
  dy: number,
  boxSize: number,
): CropView {
  const { side } = cropRect(width, height, view);
  const photoPxPerScreenPx = side / boxSize;
  return clampView(width, height, {
    zoom: view.zoom,
    cx: view.cx - (dx * photoPxPerScreenPx) / width,
    cy: view.cy - (dy * photoPxPerScreenPx) / height,
  });
}

/** Where to draw the photo inside a `boxSize` square so it shows this view. */
export function viewLayout(width: number, height: number, view: CropView, boxSize: number) {
  const { sx, sy, side } = cropRect(width, height, view);
  const scale = boxSize / side;
  return { left: -sx * scale, top: -sy * scale, width: width * scale, height: height * scale };
}

/**
 * What's wrong with a picked file, or null. Only the little square is ever sent, so a big
 * photo straight off the camera is fine, and so is any kind this phone can open: the
 * cropper says so if it can't.
 */
export function pickedPhotoProblem(file: { size: number; type: string }): string | null {
  if (file.type && !file.type.startsWith("image/")) return "That isn't a picture. Pick a photo.";
  if (file.size === 0) return "That photo's empty. Pick another.";
  if (file.size > 60 * 1024 * 1024) return "That photo's too big for the app to open. Pick a smaller one.";
  return null;
}

/** A new file name for somebody's photo. The store takes plain letters only, so "Zoë B" is "zoe-b". */
export function photoFileName(playerName: string, ext: string): string {
  const plain = playerName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return `${plain || "player"}-${Math.random()}.${ext}`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // Needed so an already-uploaded (cross-origin) picture can be re-cropped
    // without tainting the canvas. Harmless for blob: URLs.
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't load the picture"));
    img.src = src;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));
}

/** Cuts the chosen square out of the photo and returns it as a small upload-ready file. */
export async function renderCrop(
  src: string,
  view: CropView,
  fileBaseName = "avatar",
): Promise<File> {
  const img = await loadImage(src);
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const { sx, sy, side } = cropRect(w, h, view);
  // Never blow a small photo up: output at most the visible square's own size.
  const out = Math.max(64, Math.min(CROP_OUTPUT_SIZE, Math.round(side)));
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Couldn't prepare the picture");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
  // WebP is smallest; a few browsers quietly hand back PNG instead.
  const blob = (await toBlob(canvas, "image/webp", 0.88)) ?? (await toBlob(canvas, "image/png", 1));
  if (!blob || blob.size === 0) throw new Error("Couldn't prepare the picture");
  const ext = blob.type === "image/png" ? "png" : "webp";
  return new File([blob], `${fileBaseName}.${ext}`, { type: blob.type });
}
