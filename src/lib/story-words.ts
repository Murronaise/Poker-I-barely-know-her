/** "Once", "Twice", "3 times": how often something happened, to start a line. */
export const howManyTimes = (n: number) => (n === 1 ? "Once" : n === 2 ? "Twice" : `${n} times`);

/** "1 minute", "45 minutes", "2 hours", "2h 5m". */
export function playedFor(minutes: number): string {
  if (minutes < 60) return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h} ${h === 1 ? "hour" : "hours"}`;
}
