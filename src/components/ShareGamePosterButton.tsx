"use client";

// Admin "Share results on WhatsApp": hands the results poster
// (/api/share/game-poster/<id>) plus a two-line caption to the phone's share
// sheet, same pattern as "Remind on WhatsApp" on /games/poll.
//
// Phones only open the share sheet straight from a tap, and making the image
// takes a few seconds, so the poster is made in the background as soon as
// the admin opens the page: call useResultsPosterShare from a component that
// is mounted for the whole page (the button itself lives in the Payments tab).
// Where files can't be shared (desktop), save the PNG and copy the caption.
//
// The poster is tied to a fingerprint of the game's players and nets: when an
// edit changes it, the old picture is dropped and a new one is made. The URL's
// version is a hash of that fingerprint, so the same game state is served from
// the CDN copy and an edit gets a fresh URL.
// The route marks data failures with the x-poster-empty header (and
// Cache-Control: no-store); that counts as a failure here.

import { askSite } from "@/lib/groups/ask-site";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Send } from "@/components/icons";
import { toast } from "sonner";
import { buildResultsCaption } from "@/lib/game-share";
import { posterVersion } from "@/lib/poster-version";
import { plainError } from "@/lib/plain-error";

type MadePoster = { file: File; fingerprint: string };

export function useResultsPosterShare(
  gameId: string,
  enabled: boolean,
  fingerprint: string,
): { share: () => Promise<void>; busy: boolean } {
  const [poster, setPoster] = useState<MadePoster | null>(null);
  const [posterBusy, setPosterBusy] = useState(false);
  const latestRequestRef = useRef(0);

  // Only a poster made for the current fingerprint counts.
  const posterFile = poster && poster.fingerprint === fingerprint ? poster.file : null;

  const loadPoster = useCallback(async (): Promise<File> => {
    const requestId = ++latestRequestRef.current;
    const res = await askSite(`/api/share/game-poster/${encodeURIComponent(gameId)}?v=${posterVersion(fingerprint)}`);
    if (!res.ok || res.headers.get("x-poster-empty")) throw new Error("Couldn't make the poster.");
    const blob = await res.blob();
    const file = new File([blob], `poker-results-${gameId}.png`, { type: "image/png" });
    // A newer request (the game was edited meanwhile) owns the state.
    if (requestId === latestRequestRef.current) {
      setPoster({ file, fingerprint });
    }
    return file;
  }, [gameId, fingerprint]);

  // Pre-generate, and again whenever the game's players / nets change.
  useEffect(() => {
    if (!enabled) return;
    loadPoster().catch(() => {});
  }, [enabled, loadPoster]);

  const saveAndCopy = async (file: File, caption: string) => {
    const href = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = href;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
    try {
      await navigator.clipboard.writeText(caption);
      toast.success("Poster saved and link copied. Paste both into WhatsApp");
    } catch {
      toast.warning("Poster saved, but couldn't copy the link. Share this page's link yourself.");
    }
  };

  const share = async () => {
    if (posterBusy) return;
    const caption = buildResultsCaption(window.location.origin, gameId);

    if (!posterFile) {
      // Not ready yet (slow connection): make it now.
      // The tap's permission to open the share sheet will have run out, so
      // ask for one more tap.
      setPosterBusy(true);
      try {
        await loadPoster();
        toast.success("Poster ready. Tap Share results again");
      } catch (err) {
        toast.error(plainError(err, "Couldn't make the poster."));
      } finally {
        setPosterBusy(false);
      }
      return;
    }

    const canShareFile = typeof navigator.canShare === "function" && navigator.canShare({ files: [posterFile] });
    if (canShareFile) {
      // No awaits before this call: it must run straight from the tap.
      try {
        await navigator.share({ files: [posterFile], text: caption });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return; // cancelled
        // Some phones refuse a picture plus text together: try the picture
        // alone, with the caption copied for pasting.
        try {
          await navigator.share({ files: [posterFile] });
          await navigator.clipboard.writeText(caption).then(
            () => toast.success("Link copied. Paste it under the poster"),
            () => {},
          );
          return;
        } catch (err2) {
          if (err2 instanceof DOMException && err2.name === "AbortError") return;
        }
      }
    }
    await saveAndCopy(posterFile, caption);
  };

  return { share, busy: posterBusy };
}

export default function ShareGamePosterButton({ share, busy }: { share: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg bg-white/5 hover:bg-[#25D366]/10 border border-white/10 hover:border-[#25D366]/40 text-white/70 hover:text-[#25D366] font-bold text-sm transition-all disabled:opacity-50"
      title="Share the results poster to WhatsApp"
    >
      {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
      {busy ? "Making poster…" : "Share results on WhatsApp"}
    </button>
  );
}
