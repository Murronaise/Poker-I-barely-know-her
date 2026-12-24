import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { COLOURS, doorPicture, EMBLEMS, emblemPicture, laidPicture, seatPicture, type Colour, type Emblem } from "./look";

it("has a light picture for every colour and emblem, and no spare ones", () => {
  const colours = Object.keys(COLOURS) as Colour[];
  const wanted = [...(Object.keys(EMBLEMS) as Emblem[]).map(emblemPicture), ...colours.flatMap((c) => [doorPicture(c), seatPicture(c), laidPicture(c)]), "/group-art/felt.webp"];
  const folder = path.join(process.cwd(), "public", "group-art");
  expect(readdirSync(folder).sort()).toEqual(wanted.map((w) => path.basename(w)).sort());
  for (const f of readdirSync(folder)) expect(statSync(path.join(folder, f)).size, f).toBeLessThan(90 * 1024);
});
