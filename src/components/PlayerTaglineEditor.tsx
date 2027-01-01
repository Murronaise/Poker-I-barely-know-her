"use client";

// Changing the line under the name on a profile page. Only rendered
// for the player themself or an admin (the profile page decides that). The
// server re-checks who may save, and the length, in /api/players/tagline.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { Pencil } from "@/components/icons";
import { toast } from "sonner";
import { ROW, RowWords } from "@/components/vault/Row";
import { FIELD, GO, PLAIN } from "@/components/vault/kit";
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
      <button type="button" onClick={open} className={ROW}>
        <Pencil size={27} aria-hidden="true" />
        <RowWords title="Change the line under the name" detail={tagline ?? "Nothing there yet"} />
      </button>
    );
  }

  const letters = [...draft].length;
  return (
    <div className="border-b border-white/[0.08] py-4">
      <label className="mb-2 block text-[17px] font-bold" htmlFor="player-tagline">
        The line under the name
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
        placeholder="Such as Always one more hand"
        className={FIELD}
        autoFocus
      />
      <p className="mt-1.5 text-[14.5px] text-[#C9C4B8]">
        {letters} of {TAGLINE_MAX} letters
      </p>
      {error && (
        <p role="alert" className="mt-1 text-[14.5px] text-red-400">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={() => void save()} disabled={saving} className={GO}>
          {saving ? "Saving…" : "Save"}
        </button>
        <button type="button" onClick={() => setEditing(false)} disabled={saving} className={PLAIN}>
          Cancel
        </button>
      </div>
    </div>
  );
}
