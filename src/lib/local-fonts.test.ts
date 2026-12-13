import { describe, it, expect } from "vitest";
import { loadLocalFonts } from "./local-fonts";

describe("loadLocalFonts", () => {
  it("loads every requested family/weight from the vendored files", async () => {
    const fonts = await loadLocalFonts([
      { family: "Geist", weights: [400, 800] },
      { family: "Geist Mono", weights: [500] },
    ]);
    expect(fonts).toHaveLength(3);
    for (const f of fonts) {
      expect(f.data.byteLength).toBeGreaterThan(1000);
      expect(f.style).toBe("normal");
    }
    expect(fonts.map((f) => [f.name, f.weight])).toEqual([
      ["Geist", 400],
      ["Geist", 800],
      ["Geist Mono", 500],
    ]);
  });

  it("throws for a family/weight with no vendored file", async () => {
    await expect(loadLocalFonts([{ family: "Geist", weights: [300] }])).rejects.toThrow(
      "no vendored font file for Geist 300",
    );
  });
});
