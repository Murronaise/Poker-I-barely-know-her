import { describe, expect, it, vi } from "vitest";
import type { Award, AwardId } from "./awards";

vi.mock("@/lib/og-data", () => ({ fetchPlayerRows: async () => [] }));

import { awardsPoster, posterRows } from "./awards-poster";

describe("posterRows", () => {
  const counts = [1, 2, 3, 4, 5, 6, 7, 8];

  it("shows every award once, in order, with no gaps", () => {
    for (const n of counts) {
      const awards = Array.from({ length: n }, (_, i) => i);
      const rows = posterRows(awards);
      expect(rows.flatMap((r) => r.awards)).toEqual(awards);
      // One on its own goes right across, so they all come before the pairs.
      const sizes = rows.map((r) => r.awards.length);
      expect(sizes).toEqual([...sizes].sort());
      expect(Math.max(...sizes)).toBeLessThanOrEqual(2);
    }
  });
  it("never makes the picture taller than WhatsApp shows whole", () => {
    for (const n of counts) {
      const rows = posterRows(Array(n).fill(0));
      expect(rows.reduce((sum, r) => sum + r.h, 0) + (rows.length - 1) * 18).toBeLessThanOrEqual(980);
    }
  });
});

describe("awardsPoster", () => {
  const ids: AwardId[] = [
    "biggest-winner", "season-champion", "luckiest-night", "most-improved",
    "iron-man", "most-rebuys", "comeback-kid", "felt-collector",
  ];
  const awards: Award[] = ids.map((id) => ({
    id, title: "Quarter Champion", player: "Bartholomew J", stat: "+£1,248.23 a night", detail: "", quip: "", value: 1, figure: { kind: "rebuys", count: 1 },
  }));

  it("draws eight awards as a PNG, 1080 across and no taller than 4:5", async () => {
    const res = await awardsPoster({} as never, { title: ["2026", "Awards"], note: "104 nights", awards });
    const png = Buffer.from(await res.arrayBuffer());
    expect(png.toString("latin1", 1, 4)).toBe("PNG");
    expect(png.readUInt32BE(16)).toBe(1080);
    expect(png.readUInt32BE(20)).toBeLessThanOrEqual(1352);
    // Without its pictures it would be under a third of this.
    expect(png.length).toBeGreaterThan(500_000);
  }, 20_000);
});
