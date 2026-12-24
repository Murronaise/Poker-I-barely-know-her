import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { recordAuditServer } from "@/lib/audit-log-server";
import { saveAnswers } from "@/lib/host-answers";
import { GET, POST } from "./route";

const who = vi.hoisted(() => ({ user: null as { id: string; email: string } | null, isHost: false }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/lib/groups/who", () => ({
  requireHost: async (playersSee: string) =>
    who.user && who.isHost
      ? { group: { id: "00000000-0000-4000-8000-000000000001", name: "Home game" }, userId: who.user.id, isHost: true, sb: {} }
      : { no: Response.json({ ok: false, error: playersSee }, { status: who.user ? 403 : 401 }) },
}));
vi.mock("@/lib/supabase/service", () => ({ createSupabaseServiceClient: () => ({}) }));
vi.mock("@/lib/audit-log-server", () => ({ recordAuditServer: vi.fn(async () => true) }));
vi.mock("@/lib/host-answers", async (real) => ({ ...(await real<object>()), saveAnswers: vi.fn() }));
vi.mock("@/lib/app-people", () => ({
  loadAppPeople: async () => [{ name: "Ben", photo: null, nights: 3, userId: "b", isAdmin: false, onApp: false, regular: true, link: { expires_at: "2999-01-01", player_name: "Ben" } }],
}));

const FRI = "00000000-0000-4000-8000-000000000011";
const send = (body: unknown, type = "application/json") =>
  POST(new Request("http://x/api/admin/answers", { method: "POST", headers: { "Content-Type": type }, body: JSON.stringify(body) }) as NextRequest);
const good = { playerName: "Ben", answers: [{ optionId: FRI, seen: null, response: "yes" }] };

beforeEach(() => {
  who.user = { id: "t", email: "t@x.y" };
  who.isHost = true;
  vi.mocked(recordAuditServer).mockClear();
  vi.mocked(saveAnswers).mockReset().mockResolvedValue({ ok: true, userId: "b", playerName: "Ben", rsvps: [], dates: { [FRI]: "2026-12-25" } });
});

describe("only for hosts", () => {
  it.each([["signed out", null, 401], ["a player", { id: "b", email: "b@x.y" }, 403]])("turns away someone %s", async (_, user, status) => {
    who.user = user;
    who.isHost = false;
    for (const res of [await GET(), await send(good)]) {
      expect(res.status).toBe(status);
      expect(await res.json()).not.toHaveProperty("people");
    }
    expect(saveAnswers).not.toHaveBeenCalled();
  });
});

it("lists people without their link's details", async () => {
  const res = await GET();
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(await res.json()).toEqual({ ok: true, people: [{ name: "Ben", photo: null, userId: "b", onApp: false, regular: true, invited: true }] });
});

describe("saving", () => {
  it("saves as the host who's logged in, and notes it down", async () => {
    const res = await send(good);
    expect(await res.json()).toMatchObject({ ok: true, userId: "b", playerName: "Ben" });
    expect(saveAnswers).toHaveBeenCalledWith({}, expect.objectContaining({ playerName: "Ben", hostId: "t", changes: good.answers }), {});
    expect(recordAuditServer).toHaveBeenCalledWith(expect.anything(), { id: "t" }, "player", "Ben", "add_answers", {
      player_name: "Ben", answers: [{ night: "2026-12-25", before: null, after: "yes" }],
    });
  });
  it("notes an Undo as one", async () => {
    await send({ ...good, undo: true });
    expect(vi.mocked(recordAuditServer).mock.calls[0][4]).toBe("undo_answers");
  });
  it.each([
    ["another site's form", good, "text/plain", 415],
    ["no name", { ...good, playerName: 7 }, undefined, 400],
    ["a name that couldn't have a login", { ...good, playerName: "<b>" }, undefined, 400],
    ["no answers", { playerName: "Ben" }, undefined, 400],
  ])("refuses %s", async (_, body, type, status) => {
    expect((await send(body, type)).status).toBe(status);
    expect(saveAnswers).not.toHaveBeenCalled();
  });
  it("passes on why something couldn't be saved, and notes nothing down", async () => {
    vi.mocked(saveAnswers).mockResolvedValue({ ok: false, status: 409, error: "changed" });
    const res = await send(good);
    expect([res.status, await res.json()]).toEqual([409, { ok: false, error: "changed" }]);
    expect(recordAuditServer).not.toHaveBeenCalled();
  });
  it("doesn't give away what went wrong inside", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(saveAnswers).mockRejectedValue(new Error("secret table"));
    const res = await send(good);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("secret");
  });
});
