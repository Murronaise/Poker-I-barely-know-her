"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { toast } from "sonner";
import { Bug, Lightbulb, MessageCircle, type LucideIcon } from "@/components/icons";
import EmptyNote from "@/components/EmptyNote";
import { choice, FIELD, SMALL_GO } from "@/components/vault/kit";
import {
  CATEGORY_LABELS,
  FEEDBACK_STATUSES,
  PUBLIC_NOTE_MAX_LENGTH,
  STATUS_LABELS,
  isPublicStatus,
  type FeedbackCategory,
  type FeedbackRow,
  type FeedbackStatus,
} from "@/lib/feedback";
import { plainError } from "@/lib/plain-error";
import { dayAndTime } from "@/lib/format";

const CATEGORY_ICONS: Record<FeedbackCategory, LucideIcon> = {
  bug: Bug,
  idea: Lightbulb,
  other: MessageCircle,
};

type Filter = "all" | FeedbackStatus;

/** Small client call shared by the status buttons and the note editor. */
async function patchFeedback(body: { id: string; status?: FeedbackStatus; publicNote?: string | null }) {
  const res = await askSite("/api/admin/feedback", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !json.ok) throw new Error(json.error ?? "Couldn't change that. Nothing was changed.");
}

/**
 * The host's "Coming up" blurb for a planned / in-progress item: the only text
 * players see on What's New. Empty means the item stays off the public list.
 */
function PublicNoteEditor({
  row,
  disabled,
  onSaved,
}: {
  row: FeedbackRow;
  disabled: boolean;
  onSaved: (note: string | null) => void;
}) {
  const saved = row.publicNote ?? "";
  const [draft, setDraft] = useState(saved);
  const [saving, setSaving] = useState(false);
  const dirty = draft.trim() !== saved;

  async function save() {
    if (saving || !dirty) return;
    const next = draft.trim() === "" ? null : draft.trim();
    setSaving(true);
    try {
      await patchFeedback({ id: row.id, publicNote: next });
      onSaved(next);
      setDraft(next ?? "");
      toast.success(next ? "Saved. Players can see this on What's New." : "Note removed.");
    } catch (err) {
      toast.error(plainError(err, "Couldn't save that. Nothing was changed."));
    } finally {
      setSaving(false);
    }
  }

  const live = saved !== "";
  return (
    <div className="mt-4 border-l-2 border-[#93692F] pl-3.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={`note-${row.id}`} className="text-[15px] font-semibold text-[#E8C98F]">Your note on What&apos;s New</label>
        <span className={`text-[15px] font-semibold ${live ? "text-[#7DFF62]" : "text-[#C9C4B8]"}`}>{live ? "Showing" : "Hidden"}</span>
      </div>
      <div className="mt-2 flex gap-2">
        <input
          id={`note-${row.id}`}
          type="text"
          value={draft}
          maxLength={PUBLIC_NOTE_MAX_LENGTH}
          disabled={disabled || saving}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void save();
            }
          }}
          placeholder="e.g. Working on letting you reposition your profile picture"
          className={`${FIELD} min-w-0 flex-1 !px-3`}
        />
        <button
          type="button"
          onClick={save}
          disabled={!dirty || disabled || saving}
          className={SMALL_GO}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      <p className="mt-2 text-[14.5px] leading-snug text-[#C9C4B8]">
        {live
          ? "Players see only these words, never what they wrote."
          : "Write a line in your own words to show this on What's New. With no note it stays hidden."}
      </p>
    </div>
  );
}

export default function AdminFeedbackList({
  initial,
  comingUpReady = true,
}: {
  initial: FeedbackRow[];
  /** False until the CH1 database update is applied (no public_note column yet). */
  comingUpReady?: boolean;
}) {
  const [rows, setRows] = useState<FeedbackRow[]>(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts: Record<Filter, number> = {
    all: rows.length,
    new: rows.filter((r) => r.status === "new").length,
    seen: rows.filter((r) => r.status === "seen").length,
    planned: rows.filter((r) => r.status === "planned").length,
    in_progress: rows.filter((r) => r.status === "in_progress").length,
    done: rows.filter((r) => r.status === "done").length,
  };
  const shown = filter === "all" ? rows : rows.filter((r) => r.status === filter);

  async function setStatus(id: string, status: FeedbackStatus) {
    if (busyId) return;
    const before = rows.find((r) => r.id === id);
    if (!before || before.status === status) return;
    setBusyId(id);
    // Optimistic: flip it now, put it back if the server says no.
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r)));
    try {
      await patchFeedback({ id, status });
    } catch (err) {
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status: before.status } : r)));
      toast.error(plainError(err, "Couldn't change that. Nothing was changed."));
    } finally {
      setBusyId(null);
    }
  }

  function setNote(id: string, publicNote: string | null) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, publicNote } : r)));
  }

  if (rows.length === 0) {
    return (
      <EmptyNote picture="phone" title="Nothing yet">When a player sends feedback it lands here, and you&apos;ll get an alert.</EmptyNote>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-3 gap-2 pt-1" role="group" aria-label="Filter feedback">
        {(["all", ...FEEDBACK_STATUSES] as Filter[]).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`${choice(filter === f)} px-1 tabular-nums`}>
            {f === "all" ? "All" : STATUS_LABELS[f]} {counts[f]}
          </button>
        ))}
      </div>

      <div className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-3 pt-6">
        <h2 className="text-[19px] font-bold leading-tight">{filter === "all" ? "Inbox" : STATUS_LABELS[filter]}</h2>
        <p className="text-[15px] text-[#C9C4B8]">
          {counts.new > 0 && <b className="text-[#FF9F2E]">{counts.new} new, </b>}
          {shown.length} {shown.length === 1 ? "message" : "messages"}
        </p>
      </div>

      {shown.length === 0 && <p className="text-[17px] text-[#C9C4B8]">Nothing marked {STATUS_LABELS[filter as FeedbackStatus].toLowerCase()}</p>}
      <ul>
        {shown.map((r) => {
          const CatIcon = r.category ? CATEGORY_ICONS[r.category] : null;
          return (
            <li key={r.id} className="border-b border-white/[0.08] py-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="max-w-full truncate text-[17px] font-bold">{r.playerName}</p>
                {r.category && CatIcon && (
                  <span className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#E8C98F]">
                    <CatIcon size={18} aria-hidden="true" />
                    {CATEGORY_LABELS[r.category]}
                  </span>
                )}
                <time dateTime={r.createdAt} className="ml-auto text-[14.5px] tabular-nums text-[#C9C4B8]">{dayAndTime(r.createdAt)}</time>
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-[17px] leading-snug">{r.message}</p>
              <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={`Where you're up to with ${r.playerName}'s feedback`}>
                {FEEDBACK_STATUSES.map((s) => (
                  <button key={s} type="button" aria-pressed={r.status === s} disabled={busyId === r.id} onClick={() => setStatus(r.id, s)} className={`${choice(r.status === s)} px-1`}>
                    {STATUS_LABELS[s]}
                  </button>
                ))}
              </div>
              {comingUpReady && isPublicStatus(r.status) && <PublicNoteEditor row={r} disabled={busyId === r.id} onSaved={(note) => setNote(r.id, note)} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
