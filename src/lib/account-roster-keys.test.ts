import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { accountPlayerKeys } from "./account-roster-keys";

type Reply = { data: unknown; error: { message: string } | null };

const db = (users: Reply, aliases: Reply) =>
  ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => (table === "users" ? users : aliases) }),
        ilike: async () => aliases,
      }),
    }),
  }) as unknown as SupabaseClient;

const sam = { data: { player_name: "Sam" }, error: null };
const broken = { data: null, error: { message: "timed out" } };

describe("accountPlayerKeys", () => {
  it("gives the player's name and the names merged into it", async () => {
    const aliases = { data: [{ alias_lower: "sammy", canonical_name: "Sam" }], error: null };
    expect(await accountPlayerKeys(db(sam, aliases), "u1")).toEqual({ playerName: "Sam", keys: ["sam", "sammy"] });
  });

  it("is empty for an account with no player", async () => {
    expect(await accountPlayerKeys(db({ data: null, error: null }, broken), "u1")).toEqual({ playerName: null, keys: [] });
  });

  it("fails rather than leaving names out, so nobody's told they're all square by mistake", async () => {
    await expect(accountPlayerKeys(db(broken, broken), "u1")).rejects.toThrow("account's name");
    await expect(accountPlayerKeys(db(sam, broken), "u1")).rejects.toThrow("other names");
  });
});
