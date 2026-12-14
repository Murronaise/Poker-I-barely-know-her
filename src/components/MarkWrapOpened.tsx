"use client";

import { useEffect } from "react";
import { markWrapOpened } from "@/lib/wrap-opened";

/**
 * Renders nothing — just records (localStorage) that this quarter's wrap
 * has been opened, so QuarterWrapBanner.tsx stops surfacing it on Home.
 * A tiny client component because the wrap page itself is a server
 * component and can't touch localStorage directly.
 */
export default function MarkWrapOpened({ seasonId }: { seasonId: string }) {
  useEffect(() => {
    markWrapOpened(seasonId);
  }, [seasonId]);
  return null;
}
