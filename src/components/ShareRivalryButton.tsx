"use client";

import { Share2 } from "lucide-react";
import { useSharePicture } from "@/components/use-share-picture";
import { rivalsHref } from "@/lib/rivalries";

/**
 * "Share", next to a pair on /rivals: the picture of their head-to-head
 * (/api/share/rivalry). RivalsView only shows it once the two have played
 * enough nights together (MIN_SHARED_GAMES_FOR_RIVAL).
 */
export default function ShareRivalryButton({ a, b, version, className }: { a: string; b: string; version: string; className?: string }) {
  const { share, busy } = useSharePicture({
    src: `/api/share/rivalry?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}&v=${version}`,
    fileName: `poker-rivalry-${a}-vs-${b}.png`,
    title: `${a} vs ${b}`,
    link: rivalsHref(a, b),
  });

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      className={
        className ??
        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-[#39FF14]/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] font-bold text-xs tracking-widest uppercase transition-all disabled:opacity-50 shrink-0"
      }
    >
      <Share2 size={13} />
      {busy ? "Preparing…" : "Share"}
    </button>
  );
}
