import { describe, expect, it } from "vitest";
import { drawSeats } from "./seat-draw";
import { THE_USUAL } from "./groups/settings";

const ADMIN_PLAYER = THE_USUAL.banker;

function sameMultiset(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sorted = (xs: string[]) => [...xs].sort();
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
}

describe("drawSeats", () => {
  it("always pins the admin to seat 1 with the first button, shuffling everyone else", () => {
    const others = ["Ann", "Bob", "Cara", "Dev"];
    const names = [others[0], ADMIN_PLAYER, others[1], others[2], others[3]];
    for (let i = 0; i < 80; i++) {
      const draw = drawSeats(names, i);
      expect(draw.seats[0]).toBe(ADMIN_PLAYER);
      expect(draw.dealerSeat).toBe(0);
      expect(sameMultiset(draw.seats.slice(1), others)).toBe(true);
    }
  });

  it("leaves the fully-random draw unaffected when the admin isn't playing", () => {
    const names = ["Ann", "Bob", "Cara", "Dev"];
    const dealerSeats = new Set<number>();
    for (let i = 0; i < 80; i++) {
      const draw = drawSeats(names, i);
      expect(sameMultiset(draw.seats, names)).toBe(true);
      dealerSeats.add(draw.dealerSeat);
    }
    expect(dealerSeats.size).toBeGreaterThan(1);
  });
});
