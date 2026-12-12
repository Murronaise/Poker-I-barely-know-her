/** Escapes %, _ and \ so a string can be used in `.ilike()` for an exact,
 *  case-insensitive match with no wildcard behavior. */
export function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}
