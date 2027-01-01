"use client";

import { Share2 } from "@/components/icons";
import { useSharePicture } from "@/components/use-share-picture";

/** "Share awards": the picture of the year's awards (/api/share/awards/<year>). */
export default function ShareAwardsButton({ year, version }: { year: number; version: string }) {
  const { share, busy } = useSharePicture({
    src: `/api/share/awards/${year}?v=${version}`,
    fileName: `poker-awards-${year}.png`,
    title: `${year} awards night`,
    link: `/recap/${year}#awards`,
  });

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 px-1 text-[15px] font-semibold text-[#7DFF62] disabled:opacity-60"
    >
      <Share2 size={20} aria-hidden="true" />
      {busy ? "Preparing…" : <span>Share<span className="max-[359px]:sr-only"> awards</span></span>}
    </button>
  );
}
