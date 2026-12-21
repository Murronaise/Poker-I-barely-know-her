import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buildBackupZip } from "./export-everything";

/** Just enough of the client: one row per table, two photos in storage. */
function fakeClient(opts: { missing?: string; listFails?: boolean } = {}): SupabaseClient {
  return {
    from: (table: string) => {
      const query = {
        select: () => query,
        order: () => query,
        range: async () =>
          table === opts.missing
            ? { data: null, error: { code: "PGRST205", message: "not found" } }
            : { data: [{ id: table }], error: null },
      };
      return query;
    },
    storage: {
      from: () => ({
        list: async () =>
          opts.listFails
            ? { data: null, error: { message: "no bucket" } }
            : {
                data: [
                  { id: "1", name: "small.webp", metadata: { size: 3 } },
                  { id: "2", name: "big.webp", metadata: { size: 5000 } },
                ],
                error: null,
              },
        download: async () => ({ data: new Blob(["abc"]), error: null }),
      }),
    },
  } as unknown as SupabaseClient;
}

const unzip = async (sb: SupabaseClient) =>
  JSZip.loadAsync(await buildBackupZip(sb, { avatars: true, avatarLimits: { maxBytes: 100, maxMs: 5000 } }));

describe("buildBackupZip", () => {
  it("lists a missing table instead of failing", async () => {
    const zip = await unzip(fakeClient({ missing: "feedback" }));
    expect(zip.file("feedback.csv")).toBeNull();
    expect(zip.file("games.csv")).not.toBeNull();
    expect(await zip.file("_missing_tables.txt")!.async("string")).toContain("feedback");
  });

  it("adds photos up to the size cap and lists the rest", async () => {
    const zip = await unzip(fakeClient());
    expect(await zip.file("avatars/small.webp")!.async("string")).toBe("abc");
    expect(zip.file("avatars/big.webp")).toBeNull();
    expect(await zip.file("avatars/_skipped.txt")!.async("string")).toContain("big.webp: size limit");
  });

  it("still backs up the tables when the photos can't be listed", async () => {
    const zip = await unzip(fakeClient({ listFails: true }));
    expect(zip.file("games.csv")).not.toBeNull();
    expect(await zip.file("avatars/_skipped.txt")!.async("string")).toContain("no bucket");
  });
});
