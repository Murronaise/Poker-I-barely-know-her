import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_CRASH_ALERTS_PER_DAY, mayAlertCrash } from "./client-error-limit";

/** An in-memory push_sends with its (kind, ref) unique key. */
function fakeLedger(broken = false) {
  const rows = new Set<string>();
  const client = {
    from: () => ({
      insert: async ({ ref }: { ref: string }) => {
        if (broken) return { error: { message: "down" } };
        if (rows.has(ref)) return { error: { code: "23505", message: "duplicate" } };
        rows.add(ref);
        return { error: null };
      },
      select: () => ({
        eq: () => ({
          in: async (_c: string, refs: string[]) =>
            broken
              ? { data: null, error: { message: "down" } }
              : { data: refs.filter((r) => rows.has(r)).map((ref) => ({ ref })), error: null },
        }),
      }),
    }),
  } as unknown as SupabaseClient;
  return { rows, client };
}

describe("mayAlertCrash", () => {
  it("alerts once per distinct crash per day", async () => {
    const { client } = fakeLedger();
    expect(await mayAlertCrash(client, "2026-12-21", "boom")).toBe(true);
    expect(await mayAlertCrash(client, "2026-12-21", "boom")).toBe(false);
    expect(await mayAlertCrash(client, "2026-12-21", "bang")).toBe(true);
    expect(await mayAlertCrash(client, "2026-12-22", "boom")).toBe(true);
  });

  it("stops at the daily cap, and writes nothing more after it", async () => {
    const { client, rows } = fakeLedger();
    let sent = 0;
    for (let i = 0; i < 50; i++) if (await mayAlertCrash(client, "2026-12-21", `crash ${i}`)) sent++;
    expect(sent).toBe(MAX_CRASH_ALERTS_PER_DAY);
    expect(rows.size).toBe(MAX_CRASH_ALERTS_PER_DAY * 2);
  });

  it("never exceeds the cap when many arrive at once", async () => {
    const { client } = fakeLedger();
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) => mayAlertCrash(client, "2026-12-21", `crash ${i}`)),
    );
    expect(results.filter(Boolean)).toHaveLength(MAX_CRASH_ALERTS_PER_DAY);
  });

  it("stays quiet when the limit can't be checked", async () => {
    expect(await mayAlertCrash(fakeLedger(true).client, "2026-12-21", "boom")).toBe(false);
  });
});
