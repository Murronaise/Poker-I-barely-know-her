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
