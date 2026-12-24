import { describe, expect, it } from "vitest";
import { avatarLetters, namesPreview, nameWith } from "./names";

describe("namesPreview", () => {
  it("formats 0, 1, 2 and 3 names", () => {
    expect(namesPreview([])).toBe("");
    expect(namesPreview(["Ann"])).toBe("Ann");
    expect(namesPreview(["Ann", "Bob"])).toBe("Ann and Bob");
    expect(namesPreview(["Ann", "Bob", "Cat"])).toBe("Ann, Bob and Cat");
  });

  it("past the max, shows a singular/plural '+N others'", () => {
    expect(namesPreview(["Ann", "Bob", "Cat", "Dan"])).toBe("Ann, Bob, Cat and 1 other");
    expect(namesPreview(["Ann", "Bob", "Cat", "Dan", "Eve", "Fay"])).toBe(
      "Ann, Bob, Cat and 3 others",
    );
  });

  it("honours a custom max", () => {
    expect(namesPreview(["A", "B", "C", "D"], 2)).toBe("A, B and 2 others");
  });
});

describe("nameWith", () => {
  it("shortens most names and spells it out for names ending in s", () => {
    expect(nameWith("Ben", "has")).toBe("Ben's");
    expect(nameWith("Ben", "is")).toBe("Ben's");
    expect(nameWith("James", "has")).toBe("James has");
    expect(nameWith("ROSS", "is")).toBe("ROSS is");
  });
});

describe("avatarLetters", () => {
  it("takes two letters from one name, or one from each of two", () => {
    expect(avatarLetters("Kai")).toBe("KA");
    expect(avatarLetters("Player G")).toBe("PG");
    expect(avatarLetters("mary jane watson")).toBe("MJ");
    expect(avatarLetters("B")).toBe("B");
    expect(avatarLetters("  ")).toBe("?");
  });
});
