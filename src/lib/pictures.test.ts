import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AWARDS } from "./award-list";
import { leaderboardCategoryOrder } from "./leaderboard-data";
import { picture, seatsPicture, stampsPicture, type PictureName } from "./pictures";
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
    expect(readdirSync(folder).sort()).toEqual(names.map((n) => `${n}.webp`).sort());
    for (const name of names) {
      const { src, width, height } = picture(name);
      expect([name, ...webpSize(path.join(process.cwd(), "public", src))]).toEqual([name, width, height]);
    }
  });
  it("keeps every file small enough for a phone", () => {
    for (const file of readdirSync(folder)) {
      expect(readFileSync(path.join(folder, file)).length, file).toBeLessThan(70 * 1024);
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
