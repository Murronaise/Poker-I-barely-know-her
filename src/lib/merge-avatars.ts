/**
 * The server's pictures win; ones saved in this browser only fill gaps.
 * Names are matched case-insensitively, and dead blob: links are ignored.
 */
export function mergeAvatarMaps(
  server: Record<string, string>,
  local: Record<string, string>,
): Record<string, string> {
  const onServer = new Map(Object.entries(server).map(([name, url]) => [name.toLowerCase(), url]));
  const out = { ...server };
  for (const [name, url] of Object.entries(local)) {
    const fromServer = onServer.get(name.toLowerCase());
    if (fromServer) out[name] = fromServer;
    else if (!url.startsWith("blob:")) out[name] = url;
  }
  return out;
}
