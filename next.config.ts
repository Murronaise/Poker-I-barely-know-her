import type { NextConfig } from "next";

// One value per release, so a TV left on the page can tell there's a newer one
// (src/lib/tv-version.ts). Kept in the environment so that the build's workers,
// which each load this file, agree on it.
const build = (process.env.APP_BUILD ??= String(Date.now()));

const nextConfig: NextConfig = {
  env: { APP_BUILD: build },
  images: {
    // Avatar uploads get a unique random filename, so an optimized copy never
    // goes stale: cache it for 31 days instead of the 4-hour default (the
    // originals are ~1-2 MB, so re-optimizing them often is wasted work).
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ui-avatars.com',
      },
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
    ],
  },
  // Game sounds (~1.6 MB of short WAVs) rarely change: let phones and the
  // TV keep them for a week instead of re-downloading every game night.
  async headers() {
    return [
      {
        // Browser-side protections on every response. No Content-Security-
        // Policy yet: it needs careful tuning for Next's inline scripts.
        source: "/:path*",
        headers: [
          // Nobody else's site may show this app in a frame (clickjacking).
          // Nothing in the app frames itself, and the TV page is opened
          // directly in the TV's browser, so DENY is safe.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Keep every page, image and API response out of search results.
          // This does not affect WhatsApp/Telegram link previews.
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/sounds/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      {
        // The table's cloth and card backs. Christmas artwork is in /festive.
        source: "/looks/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" }],
      },
      {
        // The 3D pictures on tiles and award cards.
        source: "/pictures/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" }],
      },
      {
        // The TV page's script and artwork.
        source: "/tv-art/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
