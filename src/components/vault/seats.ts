/**
 * Where everybody sits round the table in public/vault/seats.webp: evenly spaced along the padded rail, from the
 * front of the table round to the left. In the units the scenes use (390 to a page's width).
 */
export function seatsRound(players: number): { x: number; y: number }[] {
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 2.63);
  const rail = Array.from({ length: 361 }, (_, i) => {
    const a = ((90 + i) * Math.PI) / 180;
    return { x: 195 + 153 * bend(Math.cos(a)), y: 171 + 123.6 * bend(Math.sin(a)) };
  });
  const along = [0];
  for (let i = 1; i < rail.length; i++) along.push(along[i - 1] + Math.hypot(rail[i].x - rail[i - 1].x, rail[i].y - rail[i - 1].y));
  return Array.from({ length: players }, (_, seat) => rail[along.findIndex((d) => d >= (along[360] * seat) / players)]);
}

/** The padded rail in public/vault/seat/*.webp, from the far end round to the right: x, y, x, y. */
const LONG_RAIL = [
  195, 156, 218, 157, 233, 159, 246, 162, 258, 166, 269, 172, 279, 180, 288, 188, 297, 199, 305, 211, 312, 224, 319, 240,
  325, 258, 330, 279, 335, 305, 341, 346, 346, 390, 348, 422, 348, 450, 347, 476, 344, 500, 339, 523, 332, 544, 324, 563,
  314, 580, 301, 595, 287, 607, 271, 617, 252, 624, 229, 628, 195, 630, 161, 628, 138, 624, 119, 617, 103, 607, 89, 595,
  76, 580, 66, 563, 58, 544, 51, 523, 46, 500, 43, 476, 42, 450, 42, 422, 44, 390, 49, 346, 55, 305, 60, 279,
  65, 258, 71, 240, 78, 224, 85, 211, 93, 199, 102, 188, 111, 180, 121, 172, 132, 166, 144, 162, 157, 159, 172, 157,
];
/** The part of that picture a page shows, in its own units. */
export const SCENE = { width: 390, top: 112, height: 560 };

/**
 * Where the others sit as you look down the long table from your own end, as percentages of the scene: clockwise from
 * your left. Evenly spaced by real distance, leaving the near end to you. Nobody in your chair means a little more room.
 */
export function seatsFromChair(others: number, seated: boolean): { left: number; top: number }[] {
  const points = Array.from({ length: LONG_RAIL.length / 2 }, (_, i) => ({ x: LONG_RAIL[i * 2], y: LONG_RAIL[i * 2 + 1] }));
  const half = points.length / 2;
  const round = [...points.slice(half), ...points.slice(0, half + 1)];
  const along = [0];
  for (let i = 1; i < round.length; i++) along.push(along[i - 1] + Math.hypot(round[i].x - round[i - 1].x, round[i].y - round[i - 1].y));
  const all = along[along.length - 1];
  const gap = !seated ? 165 : others > 7 ? 210 : 250;
  return Array.from({ length: others }, (_, seat) => {
    const d = others === 1 ? all / 2 : gap + ((all - gap * 2) * seat) / (others - 1);
    const i = Math.max(1, along.findIndex((v) => v >= d));
    const t = (d - along[i - 1]) / (along[i] - along[i - 1] || 1);
    const x = round[i - 1].x + (round[i].x - round[i - 1].x) * t;
    const y = round[i - 1].y + (round[i].y - round[i - 1].y) * t;
    return { left: (x / SCENE.width) * 100, top: ((y - SCENE.top) / SCENE.height) * 100 };
  });
}
