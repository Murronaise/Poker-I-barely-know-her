// Short, stable version string for a share-poster URL (?v=...). The same
// content always gives the same string, so the CDN can reuse the finished
// picture; any change to the content gives a new string (and a new URL).
export function posterVersion(content: string): string {
  // FNV-1a, 32 bit: tiny, deterministic, no crypto needed (not a secret).
  let h = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    h ^= content.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}
