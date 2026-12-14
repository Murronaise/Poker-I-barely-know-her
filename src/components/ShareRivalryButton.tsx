"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { rivalsHref } from "@/lib/rivalries";

/**
 * "Share" button next to a head-to-head pairing on /rivals (F9's 1st
 * sub-pick — "You vs Kai"): fetches the rivalry card
 * (/api/share/rivalry?a=<a>&b=<b>) and hands the PNG to the native share
 * sheet, same navigator.share-with-file pattern ShareAwardsButton.tsx
 * already uses for the awards-night card (not the WhatsApp-caption variant
 * ShareGamePosterButton.tsx uses for the results poster — there's no
 * editable game to caption here, just a static card for this pairing).
 *
 * Only rendered by the caller once there's enough shared history for a
 * pairing to be worth sharing (RivalsView.tsx gates this on the same
 * MIN_SHARED_GAMES_FOR_RIVAL threshold the profile page's own rivalry picks
 * use) — this component itself has no opinion on that, it just shares
 * whatever `a`/`b` it's given.
 */
export default function ShareRivalryButton({ a, b, className }: { a: string; b: string; className?: string }) {
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    const url = `${window.location.origin}${rivalsHref(a, b)}`;
    try {
      const res = await fetch(`/api/share/rivalry?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`);
      if (!res.ok) throw new Error(`image ${res.status}`);
      const blob = await res.blob();
      const file = new File([blob], `poker-rivalry-${a}-vs-${b}.png`, { type: "image/png" });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `${a} vs ${b}`, url });
        } catch (err) {
          if ((err as Error).name !== "AbortError") throw err;
        }
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = file.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      toast.success("Rivalry card downloaded.");
    } catch (err) {
      console.error("[share] rivalry card failed", err);
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Couldn't make the image. Link copied instead.");
      } catch {
        toast.error("Couldn't share this rivalry.");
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
        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-[#39FF14]/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] font-bold text-xs tracking-widest uppercase transition-all disabled:opacity-50 shrink-0"
      }
    >
      <Share2 size={13} />
      {busy ? "Preparing…" : "Share"}
    </button>
  );
}
