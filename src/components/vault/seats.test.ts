import { expect, it } from "vitest";
import { seatsRound } from "./seats";

it.each([1, 2, 8, 12])("sits %i round the table without anybody on top of anybody", (n) => {
  const seats = seatsRound(n);
  expect(seats).toHaveLength(n);
  // The first is at the front, in the middle.
  expect(Math.round(seats[0].x)).toBe(195);
  seats.forEach((a, i) => {
    expect(a.x).toBeGreaterThan(40);
    expect(a.x).toBeLessThan(350);
    seats.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(60));
  });
});
