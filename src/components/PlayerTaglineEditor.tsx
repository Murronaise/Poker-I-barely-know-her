"use client";

// "Add a tagline" / "Edit tagline" control on a profile page. Only rendered
// for the player themself or an admin (the profile page decides that). The
// server re-checks who may save, and the length, in /api/players/tagline.

import { useState } from "react";
import { toast } from "sonner";
import { TAGLINE_MAX } from "@/lib/player-tagline";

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
      const res = await fetch("/api/players/tagline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: playerName, tagline: draft }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; tagline?: string | null; error?: string } | null;
      if (!res.ok || !body?.ok) {
        setError(body?.error ?? "Couldn't save the tagline.");
        return;
      }
      onSaved(body.tagline ?? null);
      setEditing(false);
      toast.success(body.tagline ? "Tagline saved." : "Tagline removed.");
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!editing) {
    return (
      <div className="mt-3">
        <button
          type="button"
          onClick={open}
          className="inline-flex items-center gap-2 min-h-11 text-xs font-bold tracking-widest uppercase px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] transition-colors"
        >
          {tagline ? "Edit tagline" : "Add a tagline"}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-3 max-w-md">
      <label className="block text-xs font-bold tracking-widest uppercase text-white/50 mb-1.5" htmlFor="player-tagline">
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
        className="w-full rounded-lg bg-white/5 border border-white/10 focus:border-[#39FF14]/50 px-3 py-2 text-base text-white placeholder:text-white/30 outline-none"
        autoFocus
      />
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="text-xs text-white/40 tabular-nums">
          {draft.length}/{TAGLINE_MAX}
        </span>
        {error && <span className="text-xs text-red-400">{error}</span>}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="min-h-11 text-xs font-bold tracking-widest uppercase px-4 py-2.5 rounded-lg bg-[#39FF14]/15 border border-[#39FF14]/40 text-[#39FF14] disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => setEditing(false)}
          disabled={saving}
          className="min-h-11 text-xs font-bold tracking-widest uppercase px-4 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white/70"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
