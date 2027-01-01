"use client";

import { Share2 } from "@/components/icons";
import { useSharePicture } from "@/components/use-share-picture";

/** "Share results": the picture of one night's results (/api/share/game/<id>). */
export default function ShareResultsButton({ gameId, version, className, short = false }: { gameId: string; version: string; className?: string; /** "Share", where there is no room for more. */ short?: boolean }) {
  const id = encodeURIComponent(gameId);
  const { share, busy } = useSharePicture({
    src: `/api/share/game/${id}?v=${version}`,
    fileName: `poker-results-${gameId}.png`,
    title: "Poker results",
    link: `/games/history/${id}`,
  });

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      aria-label={short ? "Share results" : undefined}
      className={
        className ??
        "inline-flex min-h-11 items-center gap-2 px-3.5 rounded-xl bg-[#7DFF62]/10 border border-[#7DFF62]/30 text-[#7DFF62] hover:bg-[#7DFF62]/20 disabled:opacity-60 transition-colors font-bold text-sm"
      }
    >
      <Share2 size={short ? 20 : 16} aria-hidden="true" />
      {short ? <span className="max-[389px]:sr-only">{busy ? "Wait" : "Share"}</span> : busy ? "Preparing…" : "Share results"}
    </button>
  );
}
