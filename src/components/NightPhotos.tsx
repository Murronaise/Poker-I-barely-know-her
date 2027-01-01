"use client";

// Photos from the night, for people who are logged in. Hidden until the database
// change is made. Pictures are shrunk and made again on the phone before they go.

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Camera, ChevronLeft, ChevronRight, Loader2, Trash2, X } from "@/components/icons";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import { FULL_SIDE, MOST_PHOTOS, remakePicture, SMALL_SIDE, type NightPhoto } from "@/lib/night-photos";

const ROUND = "inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-black/60 text-white transition-colors hover:border-cyan-300/60";

export default function NightPhotos({ gameId }: { gameId: string }) {
  const address = `/api/games/${encodeURIComponent(gameId)}/photos`;
  const [photos, setPhotos] = useState<NightPhoto[] | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(address, { cache: "no-store" });
      const answer = (await res.json()) as { ok: boolean; photos?: NightPhoto[] };
      if (answer.ok) setPhotos(answer.photos ?? []);
    } catch {
      /* no signal: what's showing stays */
    }
  }, [address]);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const add = async (files: File[]) => {
    let done = 0;
    let problem = "";
    for (const [i, file] of files.entries()) {
      setSending(files.length > 1 ? `Adding ${i + 1} of ${files.length}` : "Adding");
      let full, small;
      try {
        full = await remakePicture(file, FULL_SIDE);
        small = await remakePicture(full.blob, SMALL_SIDE);
      } catch {
        problem = "This phone can't open one of those pictures. Try a different one.";
        continue;
      }
      const form = new FormData();
      form.set("full", full.blob, "full.jpg");
      form.set("small", small.blob, "small.jpg");
      form.set("width", String(full.width));
      form.set("height", String(full.height));
      try {
        const answer = (await (await fetch(address, { method: "POST", body: form })).json()) as { ok: boolean; error?: string };
        if (answer.ok) done++;
        else problem = answer.error ?? "That photo didn't save. Try again.";
      } catch {
        problem = "That didn't send. Check your signal and try again.";
        break;
      }
    }
    await load();
    setSending(null);
    if (problem) toast.error(problem);
    else toast.success(done === 1 ? "Photo added." : `${done} photos added.`);
  };

  const remove = async (photo: NightPhoto) => {
    if (!(await askToConfirm({ title: "Remove this photo?", body: "It'll go for everybody, and can't be got back.", confirmLabel: "Remove", cancelLabel: "Keep it", tone: "danger" }))) return;
    try {
      const answer = (await (await fetch(`${address}?photo=${photo.id}`, { method: "DELETE" })).json()) as { ok: boolean; error?: string };
      if (!answer.ok) throw new Error(answer.error);
      setAt(null);
      await load();
    } catch (err) {
      toast.error(err instanceof Error && err.message.endsWith(".") ? err.message : "Couldn't remove that photo. Try again.");
    }
  };

  if (photos === null) return null;
  const open = at === null ? undefined : photos[at];
  return (
    <section aria-labelledby="night-photos" className="mb-4 rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="night-photos" className="flex items-center gap-2 text-lg font-black">
          <Camera size={19} aria-hidden className="text-cyan-300" /> Photos
        </h2>
        {photos.length < MOST_PHOTOS && (
          <button
            type="button"
            disabled={sending !== null}
            onClick={() => picker.current?.click()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-cyan-400/45 bg-cyan-400/15 px-4 text-[15px] font-bold text-cyan-300 transition-colors hover:bg-cyan-400/25 disabled:opacity-70"
          >
            {sending && <Loader2 size={16} aria-hidden className="animate-spin" />}
            <span aria-live="polite">{sending ?? "Add photos"}</span>
          </button>
        )}
        {/* Named kinds, not "any picture": that makes an iPhone hand over a JPEG, not its own format. */}
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length > 0) void add(files);
          }}
        />
      </div>
      {photos.length === 0 ? (
        <p className="mt-2 text-[15px] leading-snug text-white/65">Got any from the night? Only people who are logged in can see them.</p>
      ) : (
        <ul className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
          {photos.map((p, i) => (
            <li key={p.id}>
              <button type="button" onClick={() => setAt(i)} aria-label={`Open photo ${i + 1} of ${photos.length}`} className="block aspect-square w-full overflow-hidden rounded-xl border border-white/10 bg-black/40 transition-colors hover:border-cyan-300/60">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private link that changes every hour can't go through the image shrinker */}
                <img src={p.small} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <Viewer photo={open} place={`${at! + 1} of ${photos.length}`} onMove={photos.length > 1 ? (by) => setAt((n) => ((n ?? 0) + by + photos.length) % photos.length) : null} onRemove={open.mine ? () => void remove(open) : null} onClose={() => setAt(null)} />}
    </section>
  );
}

function Viewer({ photo, place, onMove, onRemove, onClose }: { photo: NightPhoto; place: string; onMove: ((by: number) => void) | null; onRemove: (() => void) | null; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const keys = useRef({ onMove, onClose });
  useEffect(() => {
    keys.current = { onMove, onClose };
  });
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // Leave the "are you sure?" its own keys.
      if (!box.current?.contains(document.activeElement)) return;
      if (e.key === "Escape") keys.current.onClose();
      if (e.key === "ArrowLeft") keys.current.onMove?.(-1);
      if (e.key === "ArrowRight") keys.current.onMove?.(1);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = scroll;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${place}`}
      className="fixed inset-0 z-[90] flex flex-col bg-black/95 text-white outline-none"
      onPointerDown={(e) => (from.current = e.clientX)}
      onPointerUp={(e) => {
        const moved = from.current === null ? 0 : e.clientX - from.current;
        from.current = null;
        if (Math.abs(moved) > 50) onMove?.(moved < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between gap-3 px-3 pb-2 pt-[calc(0.75rem+env(safe-area-inset-top))]">
        <span className="px-2 text-base font-bold tabular-nums">{place}</span>
        <span className="flex gap-2">
          {onRemove && (
            <button type="button" onClick={onRemove} aria-label="Remove this photo" className={ROUND}>
              <Trash2 size={19} />
            </button>
          )}
          <button type="button" onClick={onClose} aria-label="Close" className={ROUND}>
            <X size={21} />
          </button>
        </span>
      </div>
      <div className="relative min-h-0 flex-1 touch-pan-y select-none">
        {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
        <img key={photo.id} src={photo.url} alt={`Photo ${place} from the night`} width={photo.width} height={photo.height} draggable={false} className="h-full w-full object-contain" style={{ backgroundImage: `url("${photo.small}")`, backgroundSize: "contain", backgroundPosition: "center", backgroundRepeat: "no-repeat" }} />
      </div>
      {onMove && (
        <div className="flex justify-center gap-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={() => onMove(-1)} aria-label="Photo before" className={ROUND}>
            <ChevronLeft size={22} />
          </button>
          <button type="button" onClick={() => onMove(1)} aria-label="Next photo" className={ROUND}>
            <ChevronRight size={22} />
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
