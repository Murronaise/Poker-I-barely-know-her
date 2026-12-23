// Which requests the proxy runs on, using Next's own matching.

import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config } from "./proxy";

const runs = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

describe("the proxy and the TV", () => {
  it.each(["/tv", "/api/tv/screen", "/tv-art/tv.js", "/tv-art/fonts/a.woff2", "/tv-art/table.png"])("leaves %s alone", (url) => {
    expect(runs(url)).toBe(false);
  });
  it.each(["/tv/K742A", "/api/tv/screens", "/api/tv/link", "/api/tv/abc", "/api/tv/screen/x", "/tvx", "/tv-artist", "/", "/games/abc/tv"])("still covers %s", (url) => {
    expect(runs(url)).toBe(true);
  });
});
