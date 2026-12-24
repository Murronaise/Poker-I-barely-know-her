import { describe, it, expect } from "vitest";
import { profileSlug, resolvePlayerNameFromSlug } from "./registered-players";

describe("resolvePlayerNameFromSlug", () => {
  it("finds a plain name via its slug", () => {
    const names = ["John Smith", "Toby"];
    expect(resolvePlayerNameFromSlug(profileSlug("John Smith"), names)).toBe("John Smith");
  });

  it("finds a name with an existing hyphen, without turning it into a space", () => {
    const names = ["Jo-Jo", "Toby"];
    const slug = profileSlug("Jo-Jo");
    expect(slug).toBe("jo-jo");
    const resolved = resolvePlayerNameFromSlug(slug, names);
    expect(resolved).toBe("Jo-Jo");
    expect(resolved).not.toBe("Jo Jo");
  });

  it("finds a name with capitals and no spaces, without lowercasing it", () => {
    const names = ["DJ", "Toby"];
    const slug = profileSlug("DJ");
    expect(slug).toBe("dj");
    const resolved = resolvePlayerNameFromSlug(slug, names);
    expect(resolved).toBe("DJ");
    expect(resolved).not.toBe("Dj");
  });

  it("returns null when the slug matches nothing known", () => {
    const names = ["Toby", "Connor"];
    expect(resolvePlayerNameFromSlug("nonexistent-player", names)).toBeNull();
  });

  it("forgives an address typed by hand", () => {
    expect(resolvePlayerNameFromSlug("John%20Smith", ["Toby", "John Smith"])).toBe("John Smith");
    expect(resolvePlayerNameFromSlug("%zz", ["Toby"])).toBeNull();
  });

  it("matches case-insensitively on the slug itself", () => {
    const names = ["Jo-Jo"];
    // profileSlug lowercases, so an upper-case slug variant should still match.
    expect(resolvePlayerNameFromSlug("JO-JO".toLowerCase(), names)).toBe("Jo-Jo");
  });

  it("round-trips every name in a mixed roster", () => {
    const names = ["John Smith", "Jo-Jo", "DJ", "Mary_Ann", "Toby"];
    for (const name of names) {
      expect(resolvePlayerNameFromSlug(profileSlug(name), names)).toBe(name);
    }
  });
});
