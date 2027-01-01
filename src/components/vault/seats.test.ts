import { expect, it } from "vitest";
import { SCENE, seatsFromChair, seatsRound } from "./seats";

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

it.each([
  [1, true],
  [4, true],
  [9, true],
  [10, false],
])("sits %i others round the long table, clear of each other and of you", (others, seated) => {
  const seats = seatsFromChair(others, seated).map((s) => ({ x: (s.left / 100) * SCENE.width, y: (s.top / 100) * SCENE.height }));
  expect(seats).toHaveLength(others);
  seats.forEach((a, i) => {
    expect(a.x).toBeGreaterThan(38);
    expect(a.x).toBeLessThan(352);
    expect(a.y).toBeGreaterThan(30);
    // Your own words go at the near end.
    if (Math.abs(a.x - 195) < 110) expect(a.y).toBeLessThan(400);
    seats.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(70));
  });
  // Clockwise from your left.
  if (others > 1) expect(seats[0].x).toBeLessThan(195);
});
