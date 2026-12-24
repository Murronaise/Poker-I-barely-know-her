import { describe, expect, it } from "vitest";
import { DEFAULT_CROP, clampView, cropRect, panView, photoFileName, pickedPhotoProblem, viewLayout } from "./avatar-crop";

describe("cropRect", () => {
  it("at 1x shows the largest centred square", () => {
    expect(cropRect(400, 200, DEFAULT_CROP)).toEqual({ sx: 100, sy: 0, side: 200 });
  });

  it("zooming in halves the visible side", () => {
    expect(cropRect(200, 200, { zoom: 2, cx: 0.5, cy: 0.5 })).toEqual({ sx: 50, sy: 50, side: 100 });
  });

  it("keeps the square inside the photo", () => {
    const r = cropRect(400, 200, { zoom: 1, cx: 0.99, cy: 0.5 });
    expect(r.sx + r.side).toBeLessThanOrEqual(400);
    expect(cropRect(400, 200, { zoom: 1, cx: 0, cy: 0 }).sx).toBe(0);
  });
});

describe("clampView", () => {
  it("limits zoom and pulls the centre back inside", () => {
    const v = clampView(400, 200, { zoom: 99, cx: 5, cy: -5 });
    expect(v.zoom).toBe(4);
    expect(v.cx).toBeLessThanOrEqual(1);
    expect(v.cy).toBeGreaterThanOrEqual(0);
    expect(clampView(300, 300, { zoom: 0.2, cx: 0.5, cy: 0.5 }).zoom).toBe(1);
  });
});

describe("panView", () => {
  it("dragging right reveals more of the left of the photo", () => {
    const v = panView(400, 200, { zoom: 1, cx: 0.5, cy: 0.5 }, 20, 0, 200);
    expect(v.cx).toBeLessThan(0.5);
  });

  it("cannot drag a 1x square vertically on a wide photo", () => {
    const v = panView(400, 200, DEFAULT_CROP, 0, 50, 200);
    expect(v.cy).toBe(0.5);
  });

  it("moves the photo by exactly the drag distance on screen", () => {
    const start = { zoom: 2, cx: 0.5, cy: 0.5 };
    const box = 200;
    const before = viewLayout(400, 400, start, box);
    const after = viewLayout(400, 400, panView(400, 400, start, 30, -10, box), box);
    expect(after.left - before.left).toBeCloseTo(30);
    expect(after.top - before.top).toBeCloseTo(-10);
  });
});

describe("viewLayout", () => {
  it("fills the box at 1x on a square photo", () => {
    const l = viewLayout(300, 300, DEFAULT_CROP, 150);
    expect(l.left).toBeCloseTo(0);
    expect(l.top).toBeCloseTo(0);
    expect(l.width).toBe(150);
    expect(l.height).toBe(150);
  });
});

describe("pickedPhotoProblem", () => {
  it("lets through any photo a phone takes, however big", () => {
    expect(pickedPhotoProblem({ size: 14_000_000, type: "image/heic" })).toBeNull();
    expect(pickedPhotoProblem({ size: 5_000_000, type: "image/jpeg" })).toBeNull();
    // Some Android pickers don't say what it is.
    expect(pickedPhotoProblem({ size: 5_000_000, type: "" })).toBeNull();
  });

  it("turns away what can't be a photo", () => {
    expect(pickedPhotoProblem({ size: 5_000, type: "application/pdf" })).toMatch(/isn't a picture/);
    expect(pickedPhotoProblem({ size: 0, type: "image/jpeg" })).toMatch(/empty/);
    expect(pickedPhotoProblem({ size: 90_000_000, type: "image/png" })).toMatch(/too big/);
  });
});

describe("photoFileName", () => {
  it("uses plain letters only", () => {
    expect(photoFileName("Zoë B", "webp")).toMatch(/^zoe-b-0\.\d+(e-\d+)?\.webp$/);
    expect(photoFileName("🃏", "png")).toMatch(/^player-/);
    expect(photoFileName("../Kai/", "png")).toMatch(/^kai-/);
  });
});
