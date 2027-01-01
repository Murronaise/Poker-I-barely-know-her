"use client";

// Admin-only inline notes panel for a single historical game. Rendered on
// the history page above the Results section. Non-admins never see this —
// the parent gates render via `isAdmin`, and RLS independently rejects the
// read for non-admin sessions so a bypassed UI gate still returns nothing.
//
// The panel is collapsed by default with a one-line preview; click → expand
// → edit. Saves run on blur (debounce) so the admin doesn't have to hunt
// for a "Save" button while scribbling context.

import { useEffect, useState } from "react";
import { Save, Lock, Loader2, Check, X, Edit2, Plus, ChevronUp } from "@/components/icons";
import { saveGameNote, type GameNote } from "@/lib/game-notes-db";
import { plainError } from "@/lib/plain-error";
import { dayAndTime } from "@/lib/format";

type Props = {
  gameId: string;
  initialNote: GameNote | null | "failed";
};

const MAX_LENGTH = 4000;

export default function AdminGameNotes({ gameId, initialNote }: Props) {
  if (initialNote === "failed") {
    return (
      <section className="mt-7 flex items-center gap-3.5">
        <Lock size={27} aria-hidden="true" />
        <div className="min-w-0">
          <h2 className="text-[19px] font-bold leading-tight">Private notes</h2>
          <p className="text-[15px] font-medium text-[#C9C4B8]">Couldn&apos;t load them. Refresh the page to try again.</p>
        </div>
      </section>
    );
  }
  return <Notes gameId={gameId} initialNote={initialNote} />;
}

function Notes({ gameId, initialNote }: { gameId: string; initialNote: GameNote | null }) {
  const [note, setNote] = useState(initialNote?.note ?? "");
  // Track the last saved value so we can show a "dirty" indicator when the
  // textarea diverges. Kept in state (not a ref) so the dirty flag stays
  // in sync with React's render cycle without reading refs during render.
  const [lastSaved, setLastSaved] = useState(initialNote?.note ?? "");
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const dirty = note.trim() !== lastSaved.trim();

  // Reset the "saved" pulse after a couple of seconds so the green tick
  // doesn't sit there permanently.
  useEffect(() => {
    if (status !== "saved") return;
    // 4s is long enough that an admin glancing back after typing still
    // sees the confirmation; the previous 1.8s vanished before they
    // looked up.
    const t = window.setTimeout(() => setStatus("idle"), 4000);
    return () => window.clearTimeout(t);
  }, [status]);

  const persist = async () => {
    if (!dirty) return;
    setStatus("saving");
    setError(null);
    try {
      await saveGameNote(gameId, note);
      setLastSaved(note.trim());
      setStatus("saved");
    } catch (err) {
      const msg = plainError(err, "Couldn't save the note.");
      const looksLikeMissingTable = /relation .* does not exist/i.test(msg);
      setError(
        looksLikeMissingTable
          ? "Notes aren't switched on yet."
          : msg,
      );
      setStatus("error");
    }
  };

  return (
    <section className="mt-7">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-[19px] font-bold leading-tight">
          <Lock size={24} aria-hidden="true" />
          Private notes
        </h2>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 px-1 text-[15px] font-semibold text-[#7DFF62]">
          {open ? (
            <>
              <ChevronUp size={14} /> Close
            </>
          ) : note.trim() ? (
            <>
              <Edit2 size={14} /> Edit
            </>
          ) : (
            <>
              <Plus size={15} /> Add
            </>
          )}
        </button>
      </div>

      {!open ? (
        // Collapsed: show a single-line preview so the admin can glance at the
        // existing context without expanding. Empty state nudges them to add
        // notes the first time.
        note.trim() ? (
          <p className="text-[15px] font-medium text-[#C9C4B8] line-clamp-2 cursor-text" onClick={() => setOpen(true)}>
            {note.trim()}
          </p>
        ) : (
          <p className="text-[15px] font-medium text-[#C9C4B8]">Anything worth remembering about the night. Only hosts can see it.</p>
        )
      ) : (
        <div className="flex flex-col gap-2">
          <textarea
            value={note}
            onChange={(e) => {
              if (e.target.value.length <= MAX_LENGTH) setNote(e.target.value);
            }}
            onBlur={persist}
            placeholder="Only hosts can see this. Who turned up late, who argued about the bill…"
            rows={5}
            className="w-full bg-[#0E1011] border border-white/20 rounded-md px-3 py-2.5 text-[17px] text-white placeholder-white/50 focus:outline-none focus:border-[#7DFF62] focus:ring-1 focus:ring-[#7DFF62] transition-colors resize-y min-h-[120px]"
          />
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-sm font-semibold text-white/60 tabular-nums">
              {note.length}/{MAX_LENGTH}
            </span>
            {/* aria-live so screen readers hear the save status changes;
                aria-busy on the wrapper communicates the in-flight state to
                assistive tech without a separate announcement per status. */}
            <div className="flex items-center gap-2" role="status" aria-live="polite" aria-busy={status === "saving"}>
              {status === "saving" && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white/60">
                  <Loader2 size={11} className="animate-spin" /> Saving
                </span>
              )}
              {status === "saved" && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7DFF62]">
                  <Check size={11} /> Saved
                </span>
              )}
              {status === "error" && error && (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-red-400">
                  <X size={11} /> {error}
                </span>
              )}
              <button
                type="button"
                onClick={persist}
                disabled={!dirty || status === "saving"}
                className="inline-flex items-center gap-1.5 min-h-11 text-[15px] font-bold text-[#7DFF62] border border-[#7DFF62] disabled:opacity-40 disabled:cursor-not-allowed rounded-full px-4"
              >
                <Save size={11} />
                {dirty ? "Save now" : "Saved"}
              </button>
            </div>
          </div>
          {initialNote?.updatedAt && (
            <p className="text-xs text-white/60 tabular-nums">
              Last updated {dayAndTime(initialNote.updatedAt)}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
