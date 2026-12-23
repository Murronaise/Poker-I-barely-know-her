// Names in sentences. Pure, so both the server and the browser can use it.

/** "Toby, Harry and Sam" / "Toby, Harry, Sam and 3 others". */
export function namesPreview(names: readonly string[], max = 3): string {
  if (names.length === 0) return "";
  if (names.length <= max) {
    return names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  }
  const rest = names.length - max;
  return `${names.slice(0, max).join(", ")} and ${rest} other${rest === 1 ? "" : "s"}`;
}

/** "Ben's" for "Ben is" or "Ben has". Spelt out for names ending in s: "James has". */
export function nameWith(name: string, verb: "is" | "has"): string {
  return /s$/i.test(name) ? `${name} ${verb}` : `${name}'s`;
}
