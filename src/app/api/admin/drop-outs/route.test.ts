import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { loadDropOuts } from "@/lib/drop-outs";
import { GET } from "./route";

const who = vi.hoisted(() => ({ user: null as { id: string; email: string } | null, isHost: false }));
vi.mock("@/lib/groups/who", async () => {
  const { NextResponse } = await import("next/server");
  const no = (status: number, error: string) => ({ no: NextResponse.json({ ok: false, error }, { status }) });
  return { requireHost: async (words: string) => (!who.user ? no(401, "Log in first.") : who.isHost ? { sb: {} } : no(403, words)) };
});
vi.mock("@/lib/drop-outs", () => ({ loadDropOuts: vi.fn() }));

const dropOuts = { left: [], asked: {}, later: [], noAlerts: [] };
const ask = (query = "?date=2027-01-29") => GET(new NextRequest(`http://x/api/admin/drop-outs${query}`));

beforeEach(() => {
  who.user = { id: "t", email: "t@x.y" };
  who.isHost = true;
  vi.mocked(loadDropOuts).mockReset().mockResolvedValue(dropOuts);
});

it.each([["signed out", null, 401], ["a player", { id: "b", email: "b@x.y" }, 403]])("turns away someone %s", async (_, user, status) => {
  who.user = user;
  who.isHost = false;
  const res = await ask();
  expect(res.status).toBe(status);
  expect(await res.json()).not.toHaveProperty("dropOuts");
  expect(loadDropOuts).not.toHaveBeenCalled();
});

it("tells a host about one night, and the phone not to keep it", async () => {
  const res = await ask();
  expect(await res.json()).toEqual({ ok: true, dropOuts });
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(loadDropOuts).toHaveBeenCalledWith({}, "2027-01-29");
});

it("needs a proper date", async () => {
  for (const bad of ["", "?date=friday", "?date=2027-01-29%25"]) expect((await ask(bad)).status).toBe(400);
});

it("doesn't pass on what went wrong", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(loadDropOuts).mockRejectedValue(new Error("night_changes doesn't exist"));
  const res = await ask();
  expect([res.status, await res.json()]).toEqual([500, { ok: false, error: "That didn't work. Try again in a minute." }]);
});
