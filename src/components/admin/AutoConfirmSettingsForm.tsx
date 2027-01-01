"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { toast } from "sonner";
import {
  AUTO_CONFIRM_DEFAULTS,
  QUORUM_RANGE,
  WINDOW_RANGE,
  type AutoConfirmSettings,
} from "@/lib/auto-confirm-settings";
import { plainError } from "@/lib/plain-error";

const INPUT =
  "w-24 rounded-xl bg-black/40 border border-white/15 px-3 py-2.5 text-xl font-black text-center tabular-nums text-cyan-200 shadow-[inset_0_0_12px_rgba(232,201,143,0.08)] focus:outline-none focus:border-cyan-400/60 focus:shadow-[inset_0_0_12px_rgba(232,201,143,0.15),0_0_12px_rgba(232,201,143,0.2)] transition-[border-color,box-shadow]";

const ROW = "flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-black/20 p-3 sm:p-4";

export default function AutoConfirmSettingsForm({
  initial,
  canSave,
}: {
  initial: AutoConfirmSettings;
  canSave: boolean;
}) {
  const [quorum, setQuorum] = useState(String(initial.quorum));
  const [windowDays, setWindowDays] = useState(String(initial.windowDays));
  const [saved, setSaved] = useState<AutoConfirmSettings>(initial);
  const [busy, setBusy] = useState(false);

  const q = Number(quorum);
  const w = Number(windowDays);
  const valid =
    Number.isInteger(q) && q >= QUORUM_RANGE.min && q <= QUORUM_RANGE.max &&
    Number.isInteger(w) && w >= WINDOW_RANGE.min && w <= WINDOW_RANGE.max;
  const changed = q !== saved.quorum || w !== saved.windowDays;

  async function save() {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const res = await askSite("/api/admin/auto-confirm-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quorum: q, windowDays: w }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Couldn't save.");
      setSaved({ quorum: q, windowDays: w });
      toast.success("Saved. The next daily check will use these numbers.");
    } catch (err) {
      toast.error(plainError(err, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  }

  // Console status light for the panel header: unsaved edits vs in sync.
  const status = !valid ? "Check the numbers" : changed ? "Not saved" : "Saved";
  const statusTone = !valid
    ? "text-red-400 border-red-400/30 bg-red-500/10"
    : changed
      ? "text-amber-300 border-amber-400/30 bg-amber-400/10"
      : "text-cyan-300 border-cyan-400/30 bg-cyan-400/10";

  return (
    <div className="rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5 sm:px-5">
        <span className="text-sm font-bold text-white/80">
          The rule
        </span>
        <span
          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-bold ${statusTone}`}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
          {status}
        </span>
      </div>

      <div className="p-4 sm:p-5 flex flex-col gap-4">
        <label className={ROW}>
          <span>
            <span className="block font-black">People needed</span>
            <span className="block text-sm text-white/60">
              A night is locked in once this many people say yes ({QUORUM_RANGE.min}-{QUORUM_RANGE.max}).
            </span>
            <span className="mt-1 block text-xs text-white/50">Now: {saved.quorum}</span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={QUORUM_RANGE.min}
            max={QUORUM_RANGE.max}
            value={quorum}
            onChange={(e) => setQuorum(e.target.value)}
            className={INPUT}
          />
        </label>

        <label className={ROW}>
          <span>
            <span className="block font-black">How far ahead</span>
            <span className="block text-sm text-white/60">
              Only nights this many days away or less are locked in ({WINDOW_RANGE.min}-{WINDOW_RANGE.max}).
            </span>
            <span className="mt-1 block text-xs text-white/50">Now: {saved.windowDays} {saved.windowDays === 1 ? "day" : "days"}</span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={WINDOW_RANGE.min}
            max={WINDOW_RANGE.max}
            value={windowDays}
            onChange={(e) => setWindowDays(e.target.value)}
            className={INPUT}
          />
        </label>

        {!valid && (
          <p className="rounded-xl border border-red-400/25 bg-red-500/5 px-3 py-2 text-sm text-red-400">
            Use whole numbers: people {QUORUM_RANGE.min}-{QUORUM_RANGE.max}, days {WINDOW_RANGE.min}-{WINDOW_RANGE.max}.
          </p>
        )}
        {!canSave && (
          <p className="rounded-xl border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-sm text-amber-400">
            This can&apos;t be saved yet, so the usual numbers are being used.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={save}
            disabled={!valid || !changed || busy}
            className="min-h-11 px-6 py-3 rounded-xl bg-cyan-400 text-black font-black shadow-[0_0_18px_rgba(232,201,143,0.35)] hover:shadow-[0_0_24px_rgba(232,201,143,0.55)] transition-shadow disabled:opacity-40 disabled:shadow-none"
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setQuorum(String(AUTO_CONFIRM_DEFAULTS.quorum));
              setWindowDays(String(AUTO_CONFIRM_DEFAULTS.windowDays));
            }}
            className="min-h-11 px-4 py-3 rounded-xl border border-white/15 text-white/70 hover:text-white hover:border-cyan-400/40 font-bold transition-colors"
          >
            Back to usual ({AUTO_CONFIRM_DEFAULTS.quorum} votes, {AUTO_CONFIRM_DEFAULTS.windowDays} days)
          </button>
        </div>
      </div>
    </div>
  );
}
