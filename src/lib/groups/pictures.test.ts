import { beforeEach, expect, it, vi } from "vitest";

const at = vi.hoisted(() => ({ member: false }));
vi.mock("../supabase", () => ({ supabase: "anyone's" }));
vi.mock("./who", () => ({ requireMember: async () => (at.member ? { sb: "hilltop's", group: { id: "b" } } : { no: new Response("no", { status: 404 }) }) }));
vi.mock("./settings-db", async () => ({ loadGroupSettings: async () => (await import("./settings")).THE_USUAL }));
import { groupPicture } from "./pictures";

const draw = vi.fn(async () => new Response("png", { headers: { "Cache-Control": "public, max-age=86400", "content-type": "image/png" } }));
const get = (code?: string) => groupPicture(draw as never)(new Request("https://site.example/api/share/game/1", { headers: code ? { "x-poker-group": code } : {} }), {});
beforeEach(() => void draw.mockClear());

it("Toby's group's pictures are open, and kept for a while, as before", async () => {
  expect((await get()).headers.get("cache-control")).toBe("public, max-age=86400");
  expect(draw).toHaveBeenCalledWith("anyone's", expect.anything(), {}, "00000000-0000-4000-8000-000000000001");
});
it("another group's aren't drawn at all for someone who isn't in it", async () => {
  at.member = false;
  expect((await get("hilltop-code")).status).toBe(404);
  expect(draw).not.toHaveBeenCalled();
});
it("and are drawn for a member from that group's things, and never kept", async () => {
  at.member = true;
  const res = await get("hilltop-code");
  expect([res.status, res.headers.get("cache-control"), res.headers.get("content-type")]).toEqual([200, "private, no-store", "image/png"]);
  expect(draw).toHaveBeenCalledWith("hilltop's", expect.anything(), {}, "b");
});
