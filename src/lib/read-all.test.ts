import { describe, expect, it } from "vitest";
import { readAll } from "./read-all";

const table = (n: number) => {
  const asked: string[] = [];
  const rows = Array.from({ length: n }, (_, i) => i);
  return { asked, page: async (from: number, to: number) => (asked.push(`${from}-${to}`), { data: rows.slice(from, to + 1), error: null }) };
};

describe("reading every row", () => {
  it("asks once when they fit", async () => {
    const t = table(155);
    expect((await readAll<number>(t.page)).data).toHaveLength(155);
    expect(t.asked).toEqual(["0-999"]);
  });
  it("keeps going past a thousand, missing none and repeating none", async () => {
    const t = table(2300);
    const { data } = await readAll<number>(t.page);
    expect(data).toEqual(Array.from({ length: 2300 }, (_, i) => i));
    expect(t.asked).toHaveLength(3);
  });
  it("copes with exactly a thousand, and none", async () => {
    expect((await readAll(table(1000).page)).data).toHaveLength(1000);
    expect((await readAll(table(0).page)).data).toEqual([]);
  });
  it("gives an error instead of half the rows", async () => {
    const page = async (from: number) => (from === 0 ? { data: Array(1000).fill(0), error: null } : { data: null, error: { message: "gone" } });
    expect(await readAll(page)).toEqual({ data: null, error: { message: "gone" } });
  });
});
