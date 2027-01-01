"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { FIELD, GO, PLAIN } from "@/components/vault/kit";
import { toast } from "sonner";
import {
  AUTO_CONFIRM_DEFAULTS,
  QUORUM_RANGE,
  WINDOW_RANGE,
  type AutoConfirmSettings,
} from "@/lib/auto-confirm-settings";
import { plainError } from "@/lib/plain-error";

const INPUT = `${FIELD} !w-20 shrink-0 !px-2 text-center tabular-nums`;

const ROW = "flex items-center justify-between gap-5 border-b border-white/[0.08] py-4";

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
  const statusTone = !valid ? "text-red-400" : changed ? "text-[#FF9F2E]" : "text-[#7DFF62]";

  return (
    <div>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold">The rule</h2>
        <span className={`text-[15px] font-semibold ${statusTone}`}>{status}</span>
      </div>

      <div className="flex flex-col">
        <label className={ROW}>
          <span>
            <span className="block text-[17px] font-bold leading-tight">People needed</span>
            <span className="mt-0.5 block text-[15px] leading-snug text-[#C9C4B8]">
              A night is locked in once this many people say yes ({QUORUM_RANGE.min}-{QUORUM_RANGE.max}).
            </span>
            <span className="mt-1 block text-[14.5px] text-[#E8C98F]">Now: {saved.quorum}</span>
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
            <span className="block text-[17px] font-bold leading-tight">How far ahead</span>
            <span className="mt-0.5 block text-[15px] leading-snug text-[#C9C4B8]">
              Only nights this many days away or less are locked in ({WINDOW_RANGE.min}-{WINDOW_RANGE.max}).
            </span>
            <span className="mt-1 block text-[14.5px] text-[#E8C98F]">Now: {saved.windowDays} {saved.windowDays === 1 ? "day" : "days"}</span>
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
          <p className="pt-4 text-[15px] font-semibold text-red-400">
            Use whole numbers: people {QUORUM_RANGE.min}-{QUORUM_RANGE.max}, days {WINDOW_RANGE.min}-{WINDOW_RANGE.max}.
          </p>
        )}
        {!canSave && (
          <p className="pt-4 text-[15px] font-semibold text-[#FF9F2E]">
            This can&apos;t be saved yet, so the usual numbers are being used.
          </p>
        )}

        <div className="grid gap-3 pt-6">
          <button
            type="button"
            onClick={save}
            disabled={!valid || !changed || busy}
            className={GO}
          >
            {busy ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            onClick={() => {
              setQuorum(String(AUTO_CONFIRM_DEFAULTS.quorum));
              setWindowDays(String(AUTO_CONFIRM_DEFAULTS.windowDays));
            }}
            className={PLAIN}
          >
            Back to usual ({AUTO_CONFIRM_DEFAULTS.quorum} votes, {AUTO_CONFIRM_DEFAULTS.windowDays} days)
          </button>
        </div>
      </div>
    </div>
  );
}
