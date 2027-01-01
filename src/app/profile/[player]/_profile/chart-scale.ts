/** The next round amount up, for the lines on a chart: 37 is 50, 110 is 200. */
export function amountsUpTo(v: number): number {
  if (!(v > 0)) return 10;
  const tens = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((q) => q * tens).find((q) => q >= v - 1e-9)!;
}
