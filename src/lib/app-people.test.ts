import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { loadAppPeople } from "./app-people";
import { unusedLogins } from "./unused-logins";

let service: SupabaseClient;
vi.mock("./groups/service", async () => {
  const { unusedLogins } = await import("./unused-logins");
  return { createGroupClient: () => sb, loginsNeverUsed: () => unusedLogins(service) };
});

const link = (player_name: string) => ({ player_name, used_at: null, cancelled_at: null, expires_at: "2026-01-01" });
vi.mock("./invites", () => ({ unusedInvites: async () => new Map([["sam", link("Sam")], ["harry", link("Harry")]]) }));
vi.mock("./shared-data", () => ({
  getSharedData: async () => ({
    statGames: [{ id: "g", date: "1 Dec 2026", players: [{ name: "Ben", buyIn: 1, cashOut: 1 }, { name: "Harry", buyIn: 1, cashOut: 1 }] }],
    avatarMap: { Ben: "ben.png" },
    aliasPairs: [["tobby", "Toby"]],
    allPlayerNames: ["Ben", "Harry", "Tobby", "Toby", "Zed", "KAI"],
  }),
}));

const listUsers = (users: object[] | null) =>
  ({ auth: { admin: { listUsers: async () => (users ? { data: { users }, error: null } : { data: null, error: { message: "down" } }) } } }) as unknown as SupabaseClient;
const directory = [
  { user_id: "t", player_name: "Toby", is_admin: true },
  { user_id: "k", player_name: "Kai", is_admin: false },
  { user_id: "b", player_name: "Ben", is_admin: false },
];
const sb = { from: () => ({ select: async () => ({ data: directory, error: null }) }) } as unknown as SupabaseClient;

describe("who's who", () => {
  it("lists everyone once, and knows who's really been in", async () => {
    service = listUsers([{ id: "t", last_sign_in_at: "2026-12-01" }, { id: "k", last_sign_in_at: "2026-12-01" }, { id: "b", last_sign_in_at: null }]);
    const people = await loadAppPeople("a-group");
    const short = Object.fromEntries(people.map((p) => [p.name, [p.userId, p.onApp, p.nights, p.regular, !!p.link]]));
    expect(short).toEqual({
      Toby: ["t", true, 0, true, false],
      Kai: ["k", true, 0, true, false],
      // A login nobody's used: still not on the app.
      Ben: ["b", false, 1, true, false],
      Harry: [null, false, 1, true, true],
      Zed: [null, false, 0, false, false],
      Sam: [null, false, 0, true, true],
    });
    expect(people.find((p) => p.name === "Ben")?.photo).toBe("ben.png");
  });
  it("counts every login as used if that can't be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await unusedLogins(listUsers(null))).size).toBe(0);
    service = listUsers(null);
    expect((await loadAppPeople("a-group")).find((p) => p.name === "Ben")?.onApp).toBe(true);
  });
});
