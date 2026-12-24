import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const seen = vi.hoisted(() => ({ poster: null as unknown, events: [] as unknown[] }));

vi.mock("next/og", async (original) => {
  const og = await original<typeof import("next/og")>();
  class ImageResponse extends og.ImageResponse {
    constructor(...args: ConstructorParameters<typeof og.ImageResponse>) {
      super(...args);
      seen.poster = args[0];
    }
  }
  return { ...og, ImageResponse };
});
// A made-up night, so nothing here touches the database.
vi.mock("@/lib/og-data", () => ({
  fetchPlayerRows: async () => [{ name: "Bea", avatar_url: null }],
  fetchGameForOg: async () => ({
    id: "g", date: "12 Dec 2026", playedAt: "2026-12-12T20:00:00Z", duration: "4h", blinds: "", totalPot: 0, location: "",
    players: [["Alfie", 90], ["Bea", 45], ["Chuck", 20], ["Dot", 5], ["Zed", -160]].map(([name, net]) => ({ name, buyIn: 20, cashOut: 20 + Number(net), food: 0 })),
  }),
}));
vi.mock("@/lib/game-events-db", () => ({ fetchGameEventLog: async () => seen.events }));
vi.mock("@/lib/supabase", () => ({ supabase: {} }));

vi.mock("@/lib/groups/settings-db", async () => ({ loadGroupSettings: async () => (await import("@/lib/groups/settings")).THE_USUAL }));

import { GET } from "./route";

const draw = (query = "") => GET(new Request(`http://localhost/api/share/game-poster/g${query}`), { params: Promise.resolve({ id: "g" }) });

async function size(res: Response) {
  const png = Buffer.from(await res.arrayBuffer());
  expect(png.toString("latin1", 1, 4)).toBe("PNG");
  return [png.readUInt32BE(16), png.readUInt32BE(20)];
}

beforeEach(() => {
  seen.events = [];
});

describe("results poster", () => {
  it("draws both sample games as a 4:5 PNG", async () => {
    expect(await size(await draw("?demo=1"))).toEqual([1080, 1350]);
    expect(await size(await draw("?demo=big"))).toEqual([1080, 1350]);
  }, 20_000);

  it("still fits the tallest size WhatsApp shows whole with a story and four winners", async () => {
    seen.events = [
      { id: 1, event_type: "start", occurred_at: "2026-12-12T20:00:00Z" },
      { id: 2, event_type: "bust", player_name: "Zed", occurred_at: "2026-12-12T20:41:00Z" },
    ];
    const [w, h] = await size(await draw());
    expect(w).toBe(1080);
    expect(h).toBeLessThanOrEqual(1450);
  }, 20_000);

  // Each drawing costs the server at least 60 ms and a blur up to half a second,
  // which is what once made this picture take 12 seconds on the live site.
  it("stays quick: one drawing and no blurs", async () => {
    const res = await draw();
    const html = renderToStaticMarkup(seen.poster as ReactElement);
    expect(html).toContain("Alfie");
    expect(html).toContain("chicken dinner");
    expect(html).toContain("data:image/png"); // the chicken
    expect(html).not.toMatch(/box-shadow|text-shadow|filter/);
    expect(html.match(/<svg/g)).toHaveLength(1);
    await res.arrayBuffer();
  }, 20_000);
});
