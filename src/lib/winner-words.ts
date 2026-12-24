// Kept apart from night-result.ts, which reads the database, so pages that only want the words stay light.

/** "Kai", "Kai and Toby", "Kai, Toby and Harry". */
export const nameList = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** "Kai won the night", "Kai and Toby shared it". */
export const wonWords = (names: readonly string[]): string =>
  `${nameList(names)} ${names.length > 1 ? "shared it" : "won the night"}`;
