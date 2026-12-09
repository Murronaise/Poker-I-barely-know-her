import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
        source: "/sounds/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
    ];
  },
};

export default nextConfig;
