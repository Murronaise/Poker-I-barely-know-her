"use client";

import { useState, useEffect } from "react";
import { useRouter } from "@/lib/groups/nav";
import { Check, Loader2 } from "@/components/icons";
import { toast } from "sonner";
import { plainError } from "@/lib/plain-error";
import { askToConfirm } from "@/components/ConfirmDialog";
import { togglePlayerSettledDb } from "@/lib/settlements-db";
import { useIsMounted } from "@/lib/use-hydration";
import { emitSettlementToggled, onSettlementToggled } from "@/lib/settlement-events";
import { DrawnCheck, PaidBurst, PaidRowGlow, usePaidMoment } from "@/components/PaidMoment";

type Props = {
  gameId: string;
  playerName: string;
  /** When false the button is read-only — non-admins still see the badge. */
  isAdmin: boolean;
  /** Server-rendered initial state from Supabase. */
  initialSettled: boolean;
};

export default function SettlementSettleButton({ gameId, playerName, isAdmin, initialSettled }: Props) {
  const isMounted = useIsMounted();
  const router = useRouter();
  const [settled, setSettled] = useState(initialSettled);
  const [pending, setPending] = useState(false);
  // Only ever started by a tap on this button, so already-paid rows and ticks
  // synced from elsewhere on the page stay still. The row around the button
  // must be `relative` for the glow to wrap it.
  const { playing, play, stop } = usePaidMoment();

  // Re-sync from sibling toggles on the same page (e.g. admin "Reset" button
  // wipes every tick — it broadcasts with an empty playerName).
  useEffect(() => {
    return onSettlementToggled((detail) => {
      if (detail.gameId !== gameId) return;
      if (detail.playerName === "") {
        // Game-wide reset.
        setSettled(false);
        stop();
        return;
      }
      if (detail.playerName.toLowerCase() === playerName.toLowerCase()) {
        setSettled(detail.settled);
      }
    });
  }, [gameId, playerName, stop]);

  // Read-only badge for non-admins — they should still see who's paid.
  if (!isAdmin) {
    return settled ? (
      <span className="inline-flex shrink-0 items-center gap-1 text-[15px] font-semibold text-[#7DFF62]">
        <Check size={16} aria-hidden="true" />
        Paid
      </span>
    ) : (
      <span className="shrink-0 text-[15px] font-semibold text-[#FFB45C]">Not paid</span>
    );
  }

  if (!isMounted) {
    return <div aria-hidden="true" className="w-[112px] min-h-11 shrink-0" />;
  }

  const handleClick = async () => {
    if (pending) return;
    // One tap on a green "Paid" must not silently un-pay someone.
    if (settled) {
      const sure = await askToConfirm({
        title: `Mark ${playerName} as not paid?`,
        body: "Their balance goes back to what it was before you ticked it.",
        confirmLabel: "Not paid",
        tone: "danger",
      });
      if (!sure) return;
    }
    const previous = settled;
    const optimistic = !previous;
    setSettled(optimistic);
    setPending(true);
    if (optimistic) play();
    else stop();
    try {
      const next = await togglePlayerSettledDb(gameId, playerName, previous);
      setSettled(next);
      emitSettlementToggled({ gameId, playerName, settled: next });
      // Re-render the server page so "Remind unpaid" counts and the viewer's
      // own-row highlight follow the new ticks.
      router.refresh();
    } catch (err) {
      // Revert on failure (most likely RLS rejection or network blip).
      // Surface a toast so the user knows the tick they just made didn't
      // actually persist — the previous behaviour silently flipped back
      // and looked like a flaky UI glitch.
      setSettled(previous);
      stop();
      console.error("[settlement] toggle failed", err);
      toast.error(plainError(err, "That didn't save. Check your signal and try again."));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {playing && <PaidRowGlow />}
      <span className="relative inline-flex shrink-0">
        <button
          onClick={handleClick}
          disabled={pending}
          aria-pressed={settled}
          aria-label={settled ? `Mark ${playerName} as not paid` : `Mark ${playerName} as paid`}
          className={`inline-flex items-center justify-center gap-1.5 min-h-11 px-3 rounded-full text-[14.5px] font-bold border-2 transition-colors shrink-0 ${
            playing ? "" : "disabled:opacity-60"
          } ${
            settled
              ? "border-[#7DFF62] text-[#7DFF62] hover:bg-[#7DFF62]/10"
              : "border-[#FF9F2E] text-[#FFB45C] hover:bg-[#FF9F2E]/10"
          }`}
        >
          {playing ? (
            <DrawnCheck size={14} />
          ) : pending ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            settled && <Check size={16} />
          )}
          {settled ? "Paid" : "Mark as paid"}
        </button>
        {playing && <PaidBurst />}
      </span>
    </>
  );
}
