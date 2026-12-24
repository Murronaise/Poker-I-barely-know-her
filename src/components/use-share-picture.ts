"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { askSite, siteAddress } from "@/lib/groups/ask-site";

/**
 * Shares a picture the server draws: fetches it and hands it to the phone's
 * share sheet (WhatsApp and the rest). Where files can't be shared it's
 * downloaded instead, and if there's no picture to be had, the link is copied.
 *
 * Phones only open the share sheet within a few seconds of a tap, and on a slow
 * connection the picture can take longer than that. So it's kept, and one more
 * tap shares it straight away.
 */
export function useSharePicture({ src, fileName, title, link }: {
  /**
   * Put the numbers' posterVersion in it ("?v=..."). The live site keeps a copy
   * of each picture for up to a day, and without that a result that's been put
   * right would still go out with the old numbers.
   */
  src: string;
  fileName: string;
  title: string;
  /** The page the picture is about, from the top of the site ("/recap/2026"). */
  link: string;
}): { share: () => Promise<void>; busy: boolean } {
  const [busy, setBusy] = useState(false);
  const kept = useRef<{ src: string; file: File } | null>(null);

  const share = async () => {
    if (busy) return;
    setBusy(true);
    const url = `${window.location.origin}${siteAddress(link)}`;
    const already = kept.current?.src === src ? kept.current.file : null;
    try {
      let file = already;
      if (!file) {
        const res = await askSite(src);
        if (!res.ok) throw new Error(`picture ${res.status}`);
        file = new File([await res.blob()], fileName, { type: "image/png" });
        kept.current = { src, file };
      }

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title, url });
        } catch (err) {
          const reason = (err as Error).name;
          if (reason === "AbortError") return; // They closed the share sheet.
          if (reason !== "NotAllowedError" || already) throw err;
          toast.success("The picture's ready. Tap once more to share it.");
        }
        return;
      }

      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      toast.success("Picture downloaded.");
    } catch (err) {
      console.error("[share] failed", err);
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Couldn't share the picture. Link copied instead.");
      } catch {
        toast.error("Couldn't share the picture. Try again in a moment.");
      }
    } finally {
      setBusy(false);
    }
  };

  return { share, busy };
}
