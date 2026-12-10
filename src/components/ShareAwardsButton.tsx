"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";

/**
 * "Share awards": fetches the awards card (/api/share/awards/<year>) and hands
 * the PNG to the native share sheet when files can be shared (WhatsApp on
 * iPhone / Android). Otherwise downloads the image, and if that fails,
 * copies the recap link.
 */
export default function ShareAwardsButton({ year, className }: { year: number; className?: string }) {
  const [busy, setBusy] = useState(false);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    const url = `${window.location.origin}/recap/${year}#awards`;
    try {
      const res = await fetch(`/api/share/awards/${year}`);
      if (!res.ok) throw new Error(`image ${res.status}`);
      const blob = await res.blob();
      const file = new File([blob], `poker-awards-${year}.png`, { type: "image/png" });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `${year} Awards Night`, url });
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
      toast.success("Awards image downloaded.");
    } catch (err) {
      console.error("[share] failed", err);
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Couldn't make the image. Link copied instead.");
      } catch {
        toast.error("Couldn't share the awards.");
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
        "inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14] hover:bg-[#39FF14]/20 disabled:opacity-60 transition-colors font-bold text-xs tracking-widest uppercase shrink-0"
      }
    >
      <Share2 size={14} />
      {busy ? "Preparing…" : "Share awards"}
    </button>
  );
}
