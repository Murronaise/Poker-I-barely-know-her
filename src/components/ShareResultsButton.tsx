"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";

/**
 * "Share results": fetches the results card (/api/share/game/<id>) and hands
 * the PNG to the native share sheet when the browser can share files
 * (iPhone / Android). Otherwise it downloads the image, and if that fails,
 * copies the game link.
 */
export default function ShareResultsButton({ gameId, className }: { gameId: string; className?: string }) {
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    const url = `${window.location.origin}/games/history/${encodeURIComponent(gameId)}`;
    try {
      const res = await fetch(`/api/share/game/${encodeURIComponent(gameId)}`);
      if (!res.ok) throw new Error(`image ${res.status}`);
      const blob = await res.blob();
      const file = new File([blob], `poker-results-${gameId}.png`, { type: "image/png" });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: "Poker results", url });
        } catch (err) {
          if ((err as Error).name !== "AbortError") throw err; // user cancelled: not an error
        }
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      toast.success("Results image downloaded.");
    } catch (err) {
      console.error("[share] failed", err);
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Couldn't make the image. Link copied instead.");
      } catch {
        toast.error("Couldn't share the results.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      className={
        className ??
        "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14] hover:bg-[#39FF14]/20 disabled:opacity-60 transition-colors font-bold text-xs tracking-widest uppercase"
      }
    >
      <Share2 size={14} />
      {busy ? "Preparing…" : "Share results"}
    </button>
  );
}
