import { describe, expect, it, vi } from "vitest";
import type { PollTile } from "./poll-og-data";

const poll = vi.hoisted(() => ({ ok: true, tiles: [] as unknown[] }));
vi.mock("./groups/service", () => ({ createGroupClient: () => ({}) }));
vi.mock("./poll-og-data", () => ({ fetchPollTiles: async () => poll }));

import { howItStands, votePicture, votingMonths } from "./vote-picture";
import { brief } from "./send-picture";

const tile = (date: string, yes: number, more: Partial<PollTile> = {}): PollTile => ({ date, label: "", yes, min: 4, confirmed: false, gameOn: yes >= 4, ...more });

describe("the words", () => {
  it("names the month, or both when the dates run over", () => {
    expect(votingMonths([])).toBe("");
    expect(votingMonths(["2026-12-25", "2026-12-31"])).toBe("December");
    expect(votingMonths(["2026-12-31", "2027-01-02"])).toBe("Dec and Jan");
  });
  it("says how each date stands", () => {
    expect(howItStands(tile("2026-12-25", 1))).toBe("Needs 3 more");
    expect(howItStands(tile("2026-12-25", 4))).toBe("It's on");
    expect(howItStands(tile("2026-12-25", 2, { confirmed: true, gameOn: true }))).toBe("Locked in");
  });
  it("shortens only long full names", () => {
    expect(brief("Tristan")).toBe("Tristan");
    expect(brief("Bartholomew Featherstone")).toBe("Bartholomew F");
    expect(brief("Christopher-James")).toBe("Christopher-James");
  });
});

describe("the picture", () => {
  const size = async (res: Response) => {
    const png = Buffer.from(await res.arrayBuffer());
    // The table on its own is most of this.
    expect(png.length).toBeGreaterThan(300_000);
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };
  it("draws both sizes, with any number of dates", async () => {
    for (const tiles of [[], [tile("2026-12-31", 1, { min: 10 })], ["25", "26", "27", "31"].map((d) => tile(`2026-12-${d}`, 2))]) {
      poll.tiles = tiles;
      expect(await size(await votePicture("tall", "one"))).toEqual([1080, 1350]);
      expect(await size(await votePicture("link", "one"))).toEqual([1200, 630]);
    }
  }, 30_000);
  it("is marked, and never kept, when the dates couldn't be read", async () => {
    Object.assign(poll, { ok: false, tiles: [] });
    const res = await votePicture("tall", "one");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-poster-empty")).toBe("1");
    expect(res.headers.get("cache-control")).toBe("no-store");
    await res.arrayBuffer();
  }, 20_000);
});
