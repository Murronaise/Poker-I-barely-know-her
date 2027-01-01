"use client";

// "Add a tagline" / "Edit tagline" control on a profile page. Only rendered
// for the player themself or an admin (the profile page decides that). The
// server re-checks who may save, and the length, in /api/players/tagline.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { Pencil } from "@/components/icons";
import { toast } from "sonner";
import { TAGLINE_MAX } from "@/lib/player-tagline";
import { plainError } from "@/lib/plain-error";

export default function PlayerTaglineEditor({
  playerName,
  tagline,
  onSaved,
}: {
  playerName: string;
  tagline: string | null;
  onSaved: (next: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(tagline ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const open = () => {
    setDraft(tagline ?? "");
    setError("");
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const res = await askSite("/api/players/tagline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: playerName, tagline: draft }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; tagline?: string | null; error?: string } | null;
      if (!res.ok || !body?.ok) {
        setError(plainError(body?.error, "Couldn't save the tagline."));
        return;
      }
      onSaved(body.tagline ?? null);
      setEditing(false);
      toast.success(body.tagline ? "Tagline saved." : "Tagline removed.");
    } catch {
      setError("No signal. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
        <button
          type="button"
          onClick={open}
          className="inline-flex items-center gap-2 min-h-11 text-sm font-bold px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#7DFF62]/40 text-white/70 hover:text-[#7DFF62] transition-colors"
        >
          <Pencil size={14} aria-hidden="true" /> Tagline
        </button>
    );
  }

  return (
    <div className="w-full max-w-md">
      <label className="block text-sm font-bold text-white/70 mb-1.5" htmlFor="player-tagline">
        Tagline
      </label>
      <input
        id="player-tagline"
        type="text"
        value={draft}
        maxLength={TAGLINE_MAX}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") void save();
          if (e.key === "Escape") setEditing(false);
        }}
        placeholder="e.g. Always bluffs on a Tuesday"
        className="w-full rounded-lg bg-white/5 border border-white/10 focus:border-[#7DFF62]/50 px-3 py-2 text-base text-white placeholder:text-white/50 outline-none"
        autoFocus
      />
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="text-xs text-white/55 tabular-nums">
          {draft.length}/{TAGLINE_MAX}
        </span>
        {error && <span className="text-xs text-red-400">{error}</span>}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="min-h-11 text-sm font-bold px-4 py-2.5 rounded-lg bg-[#7DFF62]/15 border border-[#7DFF62]/40 text-[#7DFF62] disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={saving}
          className="min-h-11 text-sm font-bold px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white/70"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
