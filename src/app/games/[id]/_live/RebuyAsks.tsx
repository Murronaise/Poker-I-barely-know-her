"use client";

// "Tom wants to rebuy": players' requests from their own phones, at the top of the
// table where the host is already looking. One tap adds it, once the money's in the pot.

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import PlayerAvatar from "@/components/PlayerAvatar";
import { rebuyAskFor } from "@/lib/chip-requests";
import { confirmChipCountRequest, rejectChipCountRequest, type ChipCountRequestRow } from "@/lib/chip-requests-db";
import { formatMoneyPence } from "@/lib/money";
import { useMyIdentity } from "@/lib/my-identity";
import { playSound } from "@/lib/sound-pack";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

/** Whoever "asked" in a test game. It never reached the database, so answering doesn't go there either. */
export const PRETEND = "pretend";

export default function RebuyAsks({
  asks,
  players,
  onGive,
}: {
  asks: ChipCountRequestRow[];
  players: { name: string; avatar_url?: string; cashOut: number | null }[];
  /** Add it to the game. `name` is spelled the way the table has it. */
  onGive: (name: string, pounds: number) => void;
}) {
  const identity = useMyIdentity();
  const [busyId, setBusyId] = useState<string | null>(null);
  /** Answered here, so they go at once instead of when the next update comes in. */
  const [answered, setAnswered] = useState<string[]>([]);
  const waiting = asks.filter((a) => !answered.includes(a.id));

  // The host's busy dealing, so a new one makes itself heard.
  const heard = useRef<Set<string>>(new Set());
  useEffect(() => {
    const fresh = asks.filter((a) => !heard.current.has(a.id));
    if (fresh.length === 0) return;
    fresh.forEach((a) => heard.current.add(a.id));
    playSound("join");
    navigator.vibrate?.([12, 60, 12]);
  }, [asks]);

  if (waiting.length === 0) return null;

  const answer = async (ask: ChipCountRequestRow, give: string | null) => {
    if (busyId || !identity?.userId) return;
    setBusyId(ask.id);
    const amount = ask.claimedTotalPence;
    const args = { id: ask.id, resolved: { amount }, resolvedTotalPence: amount, resolvedBy: identity.userId };
    const client = createSupabaseBrowserClient();
    const result = ask.userId === PRETEND ? { ok: true as const } : give ? await confirmChipCountRequest(client, args) : await rejectChipCountRequest(client, args);
    if (!result.ok) toast.error(`Nothing was changed. ${result.error}`);
    else {
      setAnswered((ids) => [...ids, ask.id]);
      if (give) onGive(give, amount / 100);
    }
    setBusyId(null);
  };

  return (
    <ul aria-label="Rebuy requests" className="shrink-0 flex flex-col gap-2 border-b border-black/60 bg-[#070909]/55 p-2">
      {waiting.map((ask) => {
        const { name, state } = rebuyAskFor(players, ask.playerName);
        const can = state === "playing" || state === "bust";
        const amount = formatMoneyPence(ask.claimedTotalPence, { short: true });
        const note =
          state === "missing"
            ? "Not at this table. Add them first"
            : state === "cashed-out"
              ? "Already cashed out. Undo that first"
              : "Wants a rebuy";
        return (
          <li
            key={ask.id}
            className="rise-in flex flex-wrap items-center gap-x-2.5 gap-y-2 rounded-xl border border-[#7DFF62]/40 bg-[linear-gradient(180deg,rgba(57,255,20,0.13),rgba(57,255,20,0.04))] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_0_rgba(0,0,0,0.45)]"
          >
            <PlayerAvatar
              name={name}
              avatarUrl={players.find((p) => p.name === name)?.avatar_url}
              size={36}
              className="shrink-0 rounded-full border border-white/10"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-black">{name}</p>
              <p className="text-[13px] leading-snug text-white/75">{note}</p>
            </div>
            <div className="ml-auto flex gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void answer(ask, null)}
                aria-label={`Say no to ${name}'s rebuy`}
                className="min-h-11 rounded-xl border border-white/15 bg-black/40 px-3 text-[13px] font-bold text-white/75 hover:border-white/30 hover:text-white active:translate-y-px transition-colors disabled:opacity-50"
              >
                Not now
              </button>
              {can && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void answer(ask, name)}
                  aria-label={`Give ${name} the ${amount} rebuy`}
                  className="min-h-11 rounded-xl border-2 border-[#7DFF62]/60 bg-[#7DFF62]/15 px-3.5 text-[13px] font-black text-[#7DFF62] hover:bg-[#7DFF62]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.35)] active:translate-y-px transition-[background-color,box-shadow] disabled:opacity-50"
                >
                  Give {amount}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
