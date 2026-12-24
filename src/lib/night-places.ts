/** Everyone on a money night, best first, with their place. Level on profit is the same place. */
export function placed(players: readonly { name: string; buyIn: number; cashOut: number }[]): { name: string; net: number; place: number }[] {
  const pence = (p: { buyIn: number; cashOut: number }) => Math.round((p.cashOut - p.buyIn) * 100);
  return [...players]
    .sort((a, b) => pence(b) - pence(a) || a.name.localeCompare(b.name))
    .map((p) => ({ name: p.name, net: pence(p) / 100, place: 1 + players.filter((o) => pence(o) > pence(p)).length }));
}
