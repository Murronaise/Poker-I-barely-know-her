"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AUTO_CONFIRM_DEFAULTS,
  QUORUM_RANGE,
  WINDOW_RANGE,
  type AutoConfirmSettings,
} from "@/lib/auto-confirm-settings";

const INPUT =
  "w-24 rounded-xl bg-black/30 border border-white/15 px-3 py-2.5 text-lg font-black text-center text-[#FAFAFA] focus:outline-none focus:border-[#39FF14]/60";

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
      const res = await fetch("/api/admin/auto-confirm-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quorum: q, windowDays: w }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Couldn't save.");
      setSaved({ quorum: q, windowDays: w });
      toast.success("Saved. The next daily check will use these numbers.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl p-5 bg-white/5 backdrop-blur-xl border border-white/10 flex flex-col gap-6">
      <label className="flex items-center justify-between gap-4">
        <span>
          <span className="block font-black">Yes votes needed</span>
          <span className="block text-sm text-white/50">
            A night is locked in once this many people say yes ({QUORUM_RANGE.min}-{QUORUM_RANGE.max}).
          </span>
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

      <label className="flex items-center justify-between gap-4">
        <span>
          <span className="block font-black">Days ahead to look</span>
          <span className="block text-sm text-white/50">
            Only nights within this many days are confirmed ({WINDOW_RANGE.min}-{WINDOW_RANGE.max}).
          </span>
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
        <p className="text-sm text-red-400">
          Use whole numbers: votes {QUORUM_RANGE.min}-{QUORUM_RANGE.max}, days {WINDOW_RANGE.min}-{WINDOW_RANGE.max}.
        </p>
      )}
      {!canSave && (
        <p className="text-sm text-amber-400">
          The settings drawer isn&apos;t set up in the database yet, so saving won&apos;t work until it is.
          The app is using the standard numbers meanwhile.
        </p>
      )}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!valid || !changed || busy}
          className="px-5 py-3 rounded-xl bg-[#39FF14] text-black font-black uppercase tracking-wide disabled:opacity-40"
        >
          {busy ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setQuorum(String(AUTO_CONFIRM_DEFAULTS.quorum));
            setWindowDays(String(AUTO_CONFIRM_DEFAULTS.windowDays));
          }}
          className="px-4 py-3 rounded-xl border border-white/15 text-white/70 font-bold"
        >
          Standard ({AUTO_CONFIRM_DEFAULTS.quorum} votes, {AUTO_CONFIRM_DEFAULTS.windowDays} days)
        </button>
      </div>
    </div>
  );
}
