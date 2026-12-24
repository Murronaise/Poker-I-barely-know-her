import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluatePlayerAchievements } from "./achievements";
import { AWARDS } from "./award-list";
import { AWARD_LOOKS } from "./award-looks";
import { leaderboardCategoryOrder } from "./leaderboard-data";
import { FULL_ONLY, picture, seatsPicture, stampsPicture, type PictureName } from "./pictures";
import sizes from "./picture-sizes.json";

const folder = path.join(process.cwd(), "public", "pictures");

/** Width and height from the header of a see-through WebP file. */
function webpSize(file: string): [number, number] {
  const bytes = readFileSync(file);
  expect(bytes.toString("latin1", 8, 16)).toBe("WEBPVP8X");
  return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
}

describe("the pictures", () => {
  it("has a file of the stated size for every name, and no spare files", () => {
    const names = Object.keys(sizes) as PictureName[];
    expect(readdirSync(folder).sort()).toEqual(["small", ...names.map((n) => `${n}.webp`)].sort());
    for (const name of names) {
      const { src, width, height } = picture(name);
      expect([name, ...webpSize(path.join(process.cwd(), "public", src))]).toEqual([name, width, height]);
    }
  });
  it("keeps every file small enough for a phone", () => {
    for (const file of readdirSync(folder).filter((f) => f !== "small")) {
      expect(readFileSync(path.join(folder, file)).length, file).toBeLessThan(70 * 1024);
    }
  });
  it("has a lighter copy, the same shape, of everything that goes on a tile", () => {
    const names = (Object.keys(sizes) as PictureName[]).filter((n) => !FULL_ONLY.test(n));
    expect(readdirSync(path.join(folder, "small")).sort()).toEqual(names.map((n) => `${n}.webp`).sort());
    for (const name of names) {
      const { width, height } = picture(name);
      const [w, h] = webpSize(path.join(folder, "small", `${name}.webp`));
      expect(Math.abs(w / h - width / height), name).toBeLessThan(0.02);
      expect(w, name).toBeLessThanOrEqual(width);
    }
  });
  it("shows the real number of seats, from 2 to 10", () => {
    expect(seatsPicture(5.7)).toBe("seats-6");
    expect(seatsPicture(5.4)).toBe("seats-5");
    expect(seatsPicture(0)).toBe("seats-2");
    expect(seatsPicture(13)).toBe("seats-10");
  });
  it("stamps the card once a night, and stops when it's full", () => {
    expect(stampsPicture(0)).toBe("stamps-0");
    expect(stampsPicture(7)).toBe("stamps-7");
    expect(stampsPicture(41)).toBe("stamps-10");
  });
});

describe("the award list", () => {
  it("covers every leaderboard, each with a picture of its own", () => {
    expect(Object.keys(AWARDS).sort()).toEqual([...leaderboardCategoryOrder].sort());
    const pictures = Object.values(AWARDS).map((a) => a.picture);
    expect(new Set(pictures).size).toBe(pictures.length);
  });
});

describe("the badges", () => {
  const badges = evaluatePlayerAchievements("Nobody", []);
  it("each have a picture and a name of their own", () => {
    expect(badges).toHaveLength(21);
    expect(new Set(badges.map((b) => b.picture)).size).toBe(21);
    expect(new Set(badges.map((b) => b.name)).size).toBe(21);
  });
  it("each say how to earn them, in one short sentence", () => {
    for (const { name, description } of badges) {
      expect(description, name).toMatch(/^[A-Z].*[^.]\.$/);
      expect(description.length, name).toBeLessThanOrEqual(60);
    }
  });
});

describe("the yearly and quarterly awards", () => {
  it("each have a picture of their own, except that both champions wear the belt", () => {
    const pictures = Object.values(AWARD_LOOKS).map((look) => look.picture);
    expect(new Set(pictures).size).toBe(pictures.length - 1);
    expect(AWARD_LOOKS["season-champion"].picture).toBe(AWARD_LOOKS["quarter-champion"].picture);
  });
  // The picture people share is drawn on the server, which can't use WebP.
  it("have a PNG copy for the picture people share, the same shape as the original", () => {
    for (const { picture: name } of Object.values(AWARD_LOOKS)) {
      const png = readFileSync(path.join(process.cwd(), "src", "lib", "share-pictures", `${name}.png`));
      expect(png.toString("latin1", 1, 4), name).toBe("PNG");
      const { width, height } = picture(name);
      expect(png.readUInt32BE(16) / png.readUInt32BE(20), name).toBeCloseTo(width / height, 1);
    }
  });
});
