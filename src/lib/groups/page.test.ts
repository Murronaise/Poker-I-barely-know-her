// The door on a private group's pages, and which group an action's address is for.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const at = vi.hoisted(() => ({ user: null as string | null, members: [] as string[], open: false }));
vi.mock("react", async (real) => ({ ...(await real<object>()), cache: (f: unknown) => f }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("not found"); }, redirect: (to: string) => { throw new Error(`go to ${to}`); } }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims: async () => {} } }) }));
vi.mock("../supabase/server", () => ({ createSupabaseServerClient: async () => ({ auth: { getUser: async () => ({ data: { user: at.user ? { id: at.user } : null } }) } }) }));
const row = (find: (v: string) => object | null) => {
  let last = "";
  const q = { select: () => q, eq: (_: string, v: string) => ((last = v), q), is: () => q, maybeSingle: async () => ({ data: find(last), error: null }) };
  return { from: () => q };
};
vi.mock("../supabase/service", () => ({ createSupabaseServiceClient: () => row((code) => (code === "hilltop-code" ? { id: "b", name: "Hilltop", signed_out_can_view: at.open } : null)) }));
vi.mock("./service", () => ({ GROUP_ONE: "a", createGroupClient: () => row((user) => (at.members.includes(user) ? { id: "m" } : null)) }));

import { proxy } from "../../proxy";
import { groupPage } from "./page";

beforeEach(() => void Object.assign(at, { user: null, members: ["marcus"], open: false }));

describe("a private group's pages", () => {
  it("open for its members", async () => {
    at.user = "marcus";
    expect(await groupPage("hilltop-code")).toEqual({ id: "b", name: "Hilltop" });
  });
  it("aren't there for anyone else who's logged in", async () => {
    at.user = "nadia";
    for (const code of ["hilltop-code", "made-up-code", "x"]) await expect(groupPage(code)).rejects.toThrow("not found");
  });
  it("ask you to log in, without saying whether the group's real", async () => {
    await expect(groupPage("hilltop-code")).rejects.toThrow("go to /login?message=login-required&next=%2Fg%2Fhilltop-code");
    await expect(groupPage("made-up-code")).rejects.toThrow("go to /login?message=login-required&next=%2Fg%2Fmade-up-code");
  });
  it("open to everyone once its host says so", async () => {
    at.open = true;
    expect((await groupPage("hilltop-code")).id).toBe("b");
  });
});

describe("which group an action is for", () => {
  const go = async (path: string, said?: string) => {
    const res = await proxy(new NextRequest(`https://site.example${path}`, { headers: said ? { "x-poker-group": said } : {} }));
    return { to: res.headers.get("x-middleware-rewrite"), group: res.headers.get("x-middleware-request-x-poker-group"), passed: res.headers.get("x-middleware-override-headers") };
  };
  it("comes from the address", async () => {
    expect(await go("/g/hilltop-code/api/tv/screens?a=1")).toMatchObject({ to: "https://site.example/api/tv/screens?a=1", group: "hilltop-code" });
  });
  it("and never from the caller", async () => {
    expect((await go("/g/hilltop-code/api/x", "riverside-code")).group).toBe("hilltop-code");
    for (const path of ["/api/x", "/stats", "/g/hilltop-code/stats"]) {
      const res = await go(path, "riverside-code");
      expect([res.to, res.group, res.passed?.includes("x-poker-group") ?? false]).toEqual([null, null, false]);
    }
  });
});
