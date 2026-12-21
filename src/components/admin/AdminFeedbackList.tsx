"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Bug, Globe, Inbox, Lightbulb, MessageCircle, type LucideIcon } from "lucide-react";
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

const CATEGORY_ICONS: Record<FeedbackCategory, LucideIcon> = {
  bug: Bug,
  idea: Lightbulb,
  other: MessageCircle,
};

const CATEGORY_TONES: Record<FeedbackCategory, string> = {
  bug: "text-red-300 bg-red-500/10 border-red-400/30",
  idea: "text-yellow-300 bg-yellow-400/10 border-yellow-400/30",
  other: "text-white/60 bg-white/5 border-white/15",
};

const STATUS_TONES: Record<FeedbackStatus, string> = {
  new: "border-[#39FF14]/50 bg-[#39FF14]/15 text-[#39FF14]",
  seen: "border-cyan-400/50 bg-cyan-400/15 text-cyan-300",
  planned: "border-yellow-400/50 bg-yellow-400/15 text-yellow-300",
  in_progress: "border-orange-400/50 bg-orange-400/15 text-orange-300",
  done: "border-white/30 bg-white/10 text-white",
};

/** Left-edge status rail per row, same progression as STATUS_TONES. */
const STATUS_RAILS: Record<FeedbackStatus, string> = {
  new: "bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.7)]",
  seen: "bg-cyan-400/70",
  planned: "bg-yellow-400/80",
  in_progress: "bg-orange-400 shadow-[0_0_8px_rgba(251,146,60,0.6)]",
  done: "bg-white/20",
};

/** Small dot shown beside each status name in the filter bar. */
const STATUS_DOTS: Record<FeedbackStatus, string> = {
  new: "bg-[#39FF14]",
  seen: "bg-cyan-400",
  planned: "bg-yellow-400",
  in_progress: "bg-orange-400",
  done: "bg-white/40",
};

type Filter = "all" | FeedbackStatus;

function whenLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Small client call shared by the status buttons and the note editor. */
async function patchFeedback(body: { id: string; status?: FeedbackStatus; publicNote?: string | null }) {
  const res = await fetch("/api/admin/feedback", {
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
      toast.error(err instanceof Error ? err.message : "Couldn't save that. Nothing was changed.");
    } finally {
      setSaving(false);
    }
  }

  const live = saved !== "";
  return (
    <div
      className={`mt-4 rounded-xl border p-3 ${
        live ? "border-cyan-400/30 bg-cyan-400/[0.04]" : "border-white/10 bg-black/30"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={`note-${row.id}`}
          className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300/80"
        >
          <Globe size={12} aria-hidden="true" />
          Public note · What&apos;s New
        </label>
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em] ${
            live ? "border-[#39FF14]/30 bg-[#39FF14]/10 text-[#39FF14]" : "border-white/15 bg-white/5 text-white/55"
          }`}
        >
          <span
            className={`size-1.5 rounded-full ${live ? "bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.9)]" : "bg-white/30"}`}
            aria-hidden="true"
          />
          {live ? "Live" : "Hidden"}
        </span>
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
          className="flex-1 min-w-0 min-h-11 rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-white placeholder:text-white/50 focus:outline-none focus:border-cyan-400/50 focus:shadow-[0_0_12px_rgba(34,211,238,0.15)] transition-[border-color,box-shadow]"
        />
        <button
          type="button"
          onClick={save}
          disabled={!dirty || disabled || saving}
          className="min-h-11 px-4 rounded-xl border border-cyan-400/40 bg-cyan-400/10 text-sm font-black uppercase tracking-wide text-cyan-300 hover:bg-cyan-400/20 disabled:opacity-40 disabled:hover:bg-cyan-400/10 transition-colors"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      <p className={`mt-2 text-xs ${live ? "text-white/60" : "text-white/55"}`}>
        {live
          ? "Live now. Players see only these words, never what they wrote."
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
      toast.error(err instanceof Error ? err.message : "Couldn't change that. Nothing was changed.");
    } finally {
      setBusyId(null);
    }
  }

  function setNote(id: string, publicNote: string | null) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, publicNote } : r)));
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 p-8 text-center">
        <Inbox className="mx-auto text-cyan-300/40" size={32} aria-hidden="true" />
        <p className="mt-3 inline-flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] uppercase text-cyan-300/80">
          <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
          Inbox empty · nothing yet
        </p>
        <p className="mt-2 text-sm text-white/60">
          When a player sends feedback it lands here, and you&apos;ll get a notification.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter feedback">
        {(["all", ...FEEDBACK_STATUSES] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`min-h-11 inline-flex items-center gap-2 px-3.5 rounded-xl border font-mono text-xs font-bold uppercase tracking-[0.15em] transition-colors ${
              filter === f
                ? "border-cyan-400/50 bg-cyan-400/10 text-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.15)]"
                : "border-white/10 bg-white/5 text-white/60 hover:text-white hover:border-white/25"
            }`}
          >
            {f !== "all" && <span className={`size-1.5 rounded-full shrink-0 ${STATUS_DOTS[f]}`} aria-hidden="true" />}
            {f === "all" ? "All" : STATUS_LABELS[f]}
            <span className={`tabular-nums ${filter === f ? "text-cyan-300/60" : "text-white/50"}`}>{counts[f]}</span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">
            {filter === "all" ? "Inbox" : STATUS_LABELS[filter]}
          </span>
          <span className="inline-flex items-center gap-2 font-mono text-[11px] font-bold tabular-nums text-white/50">
            {counts.new > 0 && (
              <span className="rounded-md border border-[#39FF14]/30 bg-[#39FF14]/10 px-2 py-0.5 text-[#39FF14]">
                {counts.new} new
              </span>
            )}
            {shown.length} {shown.length === 1 ? "message" : "messages"}
          </span>
        </div>

        {shown.length === 0 ? (
          <p className="px-4 py-8 text-center font-mono text-xs font-bold uppercase tracking-[0.2em] text-white/55">
            Nothing marked {STATUS_LABELS[filter as FeedbackStatus].toLowerCase()}
          </p>
        ) : (
          <ul className="divide-y divide-white/5">
            {shown.map((r) => {
              const CatIcon = r.category ? CATEGORY_ICONS[r.category] : null;
              return (
                <li
                  key={r.id}
                  className={`relative p-4 transition-colors ${r.status === "new" ? "bg-[#39FF14]/[0.03]" : ""} ${
                    r.status === "done" ? "opacity-70" : ""
                  }`}
                >
                  {/* Left rail shows the message's status at a glance. */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-3 left-0 w-0.5 rounded-full ${STATUS_RAILS[r.status]}`}
                  />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <p className="font-black truncate max-w-full">{r.playerName}</p>
                    {r.category && CatIcon && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.15em] border ${CATEGORY_TONES[r.category]}`}
                      >
                        <CatIcon size={12} aria-hidden="true" />
                        {CATEGORY_LABELS[r.category]}
                      </span>
                    )}
                    <time dateTime={r.createdAt} className="font-mono text-[11px] tabular-nums text-white/55 ml-auto">
                      {whenLabel(r.createdAt)}
                    </time>
                  </div>

                  <p className="mt-3 text-base text-white/90 whitespace-pre-wrap break-words">{r.message}</p>

                  <div
                    className="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-1.5"
                    role="group"
                    aria-label={`Status of feedback from ${r.playerName}`}
                  >
                    {FEEDBACK_STATUSES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={r.status === s}
                        disabled={busyId === r.id}
                        onClick={() => setStatus(r.id, s)}
                        className={`min-h-11 rounded-lg border font-mono text-[11px] font-bold uppercase tracking-[0.1em] transition-colors disabled:opacity-60 ${
                          r.status === s
                            ? STATUS_TONES[s]
                            : "border-white/10 bg-black/20 text-white/55 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        {STATUS_LABELS[s]}
                      </button>
                    ))}
                  </div>

                  {comingUpReady && isPublicStatus(r.status) && (
                    <PublicNoteEditor row={r} disabled={busyId === r.id} onSaved={(note) => setNote(r.id, note)} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
