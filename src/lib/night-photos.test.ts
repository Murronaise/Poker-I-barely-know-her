import { expect, it } from "vitest";
import { fitWithin, pictureType, smallPath } from "./night-photos";

it("shrinks to fit, and never grows", () => {
  expect(fitWithin(4032, 3024, 1600)).toEqual({ width: 1600, height: 1200 });
  expect(fitWithin(3024, 4032, 1600)).toEqual({ width: 1200, height: 1600 });
  expect(fitWithin(300, 200, 1600)).toEqual({ width: 300, height: 200 });
  expect(fitWithin(5000, 1, 480)).toEqual({ width: 480, height: 1 });
});
it("goes by what a file is, not what it's called", () => {
  const start = (...b: number[]) => new Uint8Array([...b, ...Array(12).fill(0)]);
  expect(pictureType(start(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
  expect(pictureType(new TextEncoder().encode("RIFFxxxxWEBPVP8 "))).toBe("image/webp");
  expect(pictureType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  expect(pictureType(new Uint8Array())).toBeNull();
});
it("names the small one after the big one", () => expect(smallPath("g1/ab.jpg")).toBe("g1/ab-small.jpg"));
