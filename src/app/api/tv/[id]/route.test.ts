import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./route";

const db = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
vi.mock("@/lib/groups/settings-db", async () => ({ loadGroupSettings: async () => (await import("@/lib/groups/settings")).THE_USUAL }));
vi.mock("@/lib/tv-token", () => ({ verifyTvToken: (_: string, key: string | null) => key === "right" }));
vi.mock("@/lib/supabase/service", () => ({
  createSupabaseServiceClient: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "g1", updated_at: "2026-12-23T20:00:00Z", state: db.state }, error: null }) }) }) }),
  }),
}));

const ask = (key: string) => GET(new NextRequest(`http://x/api/tv/g1?k=${key}`), { params: Promise.resolve({ id: "g1" }) } as never);
const shown = async () => (await (await ask("right")).json()).row.state;
const game = { v: 3, meta: { venue: "Basement" }, players: [{ name: "Sam", buyIn: 20, foodSpend: 7, cashOut: null }], events: [], timer: {}, blinds: {} };

beforeEach(() => void (db.state = game));

describe("what the TV is sent", () => {
  it("is nothing without the right key", async () => {
    const res = await ask("wrong");
    expect(res.status).toBe(401);
    expect(await res.json()).not.toHaveProperty("row");
  });

  it("has the look the host picked", async () => {
    const look = { felt: "purple", back: "flamingo", night: "halloween" };
    db.state = { ...game, look };
    expect((await shown()).look).toEqual(look);
  });

  it("leaves out a look that isn't one, and what the TV has no use for", async () => {
    db.state = { ...game, look: 7, secret: "x" };
    const state = await shown();
    expect(state).not.toHaveProperty("look");
    expect(state).not.toHaveProperty("secret");
    expect(state.players[0].foodSpend).toBe(0);
  });
});
