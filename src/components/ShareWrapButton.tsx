"use client";

import { Share2 } from "@/components/icons";
import { useSharePicture } from "@/components/use-share-picture";
import type { Season } from "@/lib/seasons";

/** "Share wrap": ShareAwardsButton, for a quarter (/api/share/wrap/<year>/<quarter>). */
export default function ShareWrapButton({ season, version }: { season: Season; version: string }) {
  const page = `${season.year}/q${season.quarter}`;
  const { share, busy } = useSharePicture({
    src: `/api/share/wrap/${page}?v=${version}`,
    fileName: `poker-wrap-${season.id}.png`,
    title: `${season.label} season wrap`,
    link: `/recap/${page}#awards`,
  });

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 px-1 text-[15px] font-semibold text-[#7DFF62] disabled:opacity-60"
    >
      <Share2 size={20} aria-hidden="true" />
      {busy ? "Preparing…" : <span>Share<span className="max-[359px]:sr-only"> wrap</span></span>}
    </button>
  );
}
