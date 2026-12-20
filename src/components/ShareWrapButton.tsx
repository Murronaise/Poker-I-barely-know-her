"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import type { Season } from "@/lib/seasons";

/**
 * "Share wrap": same navigator.share-with-file pattern as ShareAwardsButton
 * (the yearly Awards Night) and ShareRivalryButton, pointed at the
 * quarterly image route instead.
 */
export default function ShareWrapButton({ season, className }: { season: Season; className?: string }) {
  const [busy, setBusy] = useState(false);
  const quarterSlug = `q${season.quarter}`;

  const share = async () => {
    if (busy) return;
    setBusy(true);
    const url = `${window.location.origin}/recap/${season.year}/${quarterSlug}#awards`;
    try {
      const res = await fetch(`/api/share/wrap/${season.year}/${quarterSlug}`);
      if (!res.ok) throw new Error(`image ${res.status}`);
      const blob = await res.blob();
      const file = new File([blob], `poker-wrap-${season.id}.png`, { type: "image/png" });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `${season.label} Season Wrap`, url });
        } catch (err) {
          if ((err as Error).name !== "AbortError") throw err;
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
      toast.success("Wrap image downloaded.");
    } catch (err) {
      console.error("[share] failed", err);
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Couldn't make the image. Link copied instead.");
      } catch {
        toast.error("Couldn't share the wrap.");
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
        "group/share inline-flex items-center gap-2 pl-3 pr-4 py-2 rounded-full bg-gradient-to-r from-[#39FF14] to-cyan-400 text-[#0E1117] shadow-[0_0_18px_rgba(57,255,20,0.35)] hover:shadow-[0_0_28px_rgba(57,255,20,0.55)] hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0 transition-all font-black text-xs tracking-widest uppercase shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      }
    >
      <Share2 size={14} className="transition-transform group-hover/share:rotate-12" />
      {busy ? "Preparing…" : "Share wrap"}
    </button>
  );
}
