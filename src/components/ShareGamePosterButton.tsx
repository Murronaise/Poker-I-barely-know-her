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
// edit changes it, the old picture is dropped and a new one is made. A poster
// older than POSTER_MAX_AGE_MS at tap time is also remade ("tap again").
// The route marks data failures with the x-poster-empty header (and
// Cache-Control: no-store); that counts as a failure here.

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { toast } from "sonner";
import { buildResultsCaption } from "@/lib/game-share";

const POSTER_MAX_AGE_MS = 10 * 60 * 1000;

type MadePoster = { file: File; fingerprint: string; madeAt: number };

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
    const res = await fetch(`/api/share/game-poster/${encodeURIComponent(gameId)}?v=${Date.now()}`);
    if (!res.ok || res.headers.get("x-poster-empty")) throw new Error("Couldn't make the poster.");
    const blob = await res.blob();
    const file = new File([blob], `poker-results-${gameId}.png`, { type: "image/png" });
    // A newer request (the game was edited meanwhile) owns the state.
    if (requestId === latestRequestRef.current) {
      setPoster({ file, fingerprint, madeAt: Date.now() });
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
      toast.success("Poster saved and link copied — paste both into WhatsApp");
    } catch {
      toast.warning("Poster saved, but couldn't copy the link. Share this page's link yourself.");
    }
  };

  const share = async () => {
    if (posterBusy) return;
    const caption = buildResultsCaption(window.location.origin, gameId);

    const stale = poster ? Date.now() - poster.madeAt > POSTER_MAX_AGE_MS : false;
    if (!posterFile || stale) {
      // Not ready yet (slow connection), or too old to trust: make it now.
      // The tap's permission to open the share sheet will have run out, so
      // ask for one more tap.
      setPosterBusy(true);
      try {
        await loadPoster();
        toast.success(posterFile ? "Poster refreshed — tap Share results again" : "Poster ready — tap Share results again");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't make the poster.");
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
            () => toast.success("Link copied — paste it under the poster"),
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
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-[#25D366]/10 border border-white/10 hover:border-[#25D366]/40 text-white/70 hover:text-[#25D366] font-bold text-xs uppercase transition-all disabled:opacity-50"
      title="Share the results poster to WhatsApp"
    >
      {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
      {busy ? "Making poster…" : "Share results on WhatsApp"}
    </button>
  );
}
