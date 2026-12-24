import sizes from "./picture-sizes.json";

/**
 * The 3D pictures on the tiles, award cards and other big cards, kept in
 * public/pictures. They were made with ComfyUI on Toby's computer:
 * docs/handoff/corner-icons says how, and its export.py writes both the files
 * and picture-sizes.json.
 */
export type PictureName = keyof typeof sizes;

/** Where a picture is and how big it is, so the page keeps its space before it arrives. */
export function picture(name: PictureName): { src: string; width: number; height: number } {
  const [width, height] = sizes[name];
  return { src: `/pictures/${name}.webp`, width, height };
}

/** These are only ever shown big (or, for the chip, are tiny already), so they've no small copy. */
export const FULL_ONLY = /^(scene-|room-|top-|chips-|chip$|door$)/;

/** The same picture from public/pictures/small, for tiles and badges. The size keeps its shape, which is all that's needed. */
export function smallPicture(name: PictureName): { src: string; width: number; height: number } {
  const full = picture(name);
  return FULL_ONLY.test(name) ? full : { ...full, src: `/pictures/small/${name}.webp` };
}

const between = (low: number, n: number, high: number) => Math.min(high, Math.max(low, Math.round(n)));

/** A table with this many of its seats taken (2 to 10). */
export const seatsPicture = (players: number) => `seats-${between(2, players, 10)}` as PictureName;

/** A loyalty card with a stamp for every night, full at ten. */
export const stampsPicture = (nights: number) => `stamps-${between(0, nights, 10)}` as PictureName;
