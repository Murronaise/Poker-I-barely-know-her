"use client";

// Two phones have changed the same live table. Shows what's different and lets
// the host keep both, or pick one. Closing it settles nothing: the save badge
// at the top of the table brings it back.

import { useState } from "react";
import { Smartphone } from "@/components/icons";
import type { LiveGameDiffLine } from "@/lib/live-game-diff";
import PlayerAvatar from "@/components/PlayerAvatar";
import ToolSheet, { DO_IT } from "./ToolSheet";

export type Clash =
  /** Someone else's phone changed the table. `canJoin`: they changed different things. */
  | { kind: "changed"; lines: LiveGameDiffLine[]; canJoin: boolean }
  /** The other phone finished or binned the night. */
  | { kind: "ended" };

const SECOND =
  "min-h-12 rounded-2xl border border-white/20 bg-black/40 px-3 text-[15px] font-bold leading-tight text-white/90 transition-colors hover:border-white/40 disabled:text-white/50";

export default function ClashSheet({
  clash,
  onJoin,
  onKeepMine,
  onTakeTheirs,
  onClose,
}: {
  clash: Clash;
  onJoin: () => Promise<void>;
  onKeepMine: () => void;
  onTakeTheirs: () => Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const wait = (job: () => Promise<void>) => () => {
    setBusy(true);
    void job().finally(() => setBusy(false));
  };

  if (clash.kind === "ended") {
    return (
      <ToolSheet
        title="This night was ended on another phone"
        onClose={onClose}
        dock={
          <button type="button" onClick={onKeepMine} className={DO_IT}>
            Bring the table back
          </button>
        }
      >
        <p className="text-[15px] leading-relaxed text-white/75">
          If that was right, close this and leave the page. If the game&apos;s still going, bring the table back as it is on this phone.
        </p>
      </ToolSheet>
    );
  }

  const { lines, canJoin } = clash;
  return (
    <ToolSheet
      title="Two phones changed this table"
      onClose={onClose}
      dock={
        <div className="space-y-2.5">
          {canJoin && (
            <button type="button" disabled={busy} onClick={wait(onJoin)} className={DO_IT}>
              {busy ? "One moment" : "Keep both"}
            </button>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" disabled={busy} onClick={onKeepMine} className={SECOND}>
              Use this phone&apos;s
            </button>
            <button type="button" disabled={busy} onClick={wait(onTakeTheirs)} className={SECOND}>
              Use the other&apos;s
            </button>
          </div>
        </div>
      }
    >
      <p className="mb-3 text-[15px] leading-relaxed text-white/75">
        {canJoin
          ? "They changed different things, so you can keep both and nothing gets lost."
          : "Both changed the same thing, so pick the one that's right. You can put the rest back afterwards."}
      </p>
      {lines.length > 0 ? (
        <ul className="space-y-2">
          {lines.map((l) => (
            <li key={l.player} className="rounded-2xl border border-white/10 bg-black/30 p-3">
              <div className="mb-2 flex items-center gap-2.5">
                <PlayerAvatar name={l.player} avatarUrl={l.photo} size={32} className="shrink-0 rounded-full" />
                <b className="min-w-0 truncate text-base font-black">{l.player}</b>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                {[
                  { phone: "This phone", says: l.here, tint: "text-[#7DFF62]" },
                  { phone: "The other", says: l.there, tint: "text-[#E8C98F]" },
                ].map((side) => (
                  <div key={side.phone} className="rounded-xl bg-white/5 px-2.5 py-2">
                    <dt className={`flex items-center gap-1 text-[13px] font-bold ${side.tint}`}>
                      <Smartphone size={13} aria-hidden /> {side.phone}
                    </dt>
                    <dd className="mt-0.5 text-[15px] font-bold leading-snug tabular-nums text-white">{side.says}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl border border-white/10 bg-black/30 p-3 text-[15px] text-white/80">
          {canJoin
            ? "Everyone's money is the same on both. It's something smaller, like the clock or the seats."
            : "Everyone's money is the same on both. It's probably one rebuy noted on both phones, so either will do."}
        </p>
      )}
    </ToolSheet>
  );
}
