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
};

export default nextConfig;
