import { beforeEach, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { checkDropOuts } from "@/lib/drop-outs";
import { POST } from "./route";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/service", () => ({ createSupabaseServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/drop-outs", () => ({ checkDropOuts: vi.fn() }));
// Which groups it goes to is tested in lib/groups/every.test.ts.
vi.mock("@/lib/groups/every", () => ({
  groupsWaiting: async () => new Set(["g"]),
  forEachGroup: async (work: (sb: object) => Promise<unknown>) => [await work({}).then((result) => ({ groupId: "g", result }), (err: Error) => ({ groupId: "g", error: err.message }))],
}));

const call = (authorization?: string) =>
  POST(new Request("http://x/api/cron/drop-outs", { method: "POST", headers: authorization ? { authorization } : {} }) as NextRequest);

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockReset().mockImplementation(async (_, { p_key }) => ({ data: p_key === "right", error: null }));
  vi.mocked(checkDropOuts).mockReset().mockResolvedValue({ nights: 1, errors: [] });
});

it("only answers the database's timer", async () => {
  for (const wrong of [undefined, "Bearer ", "right", "Bearer wrong", "Basic right"]) expect((await call(wrong)).status).toBe(401);
  expect(checkDropOuts).not.toHaveBeenCalled();
  const res = await call("Bearer right");
  expect([res.status, await res.json()]).toEqual([200, { ok: true, nights: 1 }]);
  expect(rpc).toHaveBeenLastCalledWith("is_drop_outs_timer", { p_key: "right" });
});

it("lets nobody in when the key can't be checked", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "no such function" } });
  expect((await call("Bearer right")).status).toBe(500);
  expect(checkDropOuts).not.toHaveBeenCalled();
});

it("doesn't give anything away when it goes wrong", async () => {
  vi.mocked(checkDropOuts).mockResolvedValue({ nights: 1, errors: ["2027-01-29: Ben's row"] });
  expect(await (await call("Bearer right")).json()).toEqual({ ok: false, nights: 1 });
  vi.mocked(checkDropOuts).mockRejectedValue(new Error("Ben's row"));
  expect(await (await call("Bearer right")).json()).toEqual({ ok: false, nights: 0 });
});
