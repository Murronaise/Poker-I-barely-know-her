"use client";

import { Share2 } from "lucide-react";
import { useSharePicture } from "@/components/use-share-picture";

/** "Share awards": the picture of the year's awards (/api/share/awards/<year>). */
export default function ShareAwardsButton({ year, version, className }: { year: number; version: string; className?: string }) {
  const { share, busy } = useSharePicture({
    src: `/api/share/awards/${year}?v=${version}`,
    fileName: `poker-awards-${year}.png`,
    title: `${year} Awards Night`,
    link: `/recap/${year}#awards`,
  });

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      className={
        className ??
        "group/share inline-flex items-center gap-2 pl-3 pr-4 py-2 rounded-full bg-gradient-to-r from-[#39FF14] to-cyan-400 text-[#0E1117] shadow-[0_0_18px_rgba(57,255,20,0.35)] hover:shadow-[0_0_28px_rgba(57,255,20,0.55)] hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0 transition-all font-black text-xs tracking-widest uppercase shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      }
    >
      <Share2 size={14} className="transition-transform group-hover/share:rotate-12" />
      {busy ? "Preparing…" : "Share awards"}
    </button>
  );
}
