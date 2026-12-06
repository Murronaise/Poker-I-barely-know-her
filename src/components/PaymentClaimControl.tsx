"use client";

// "I've paid" / pending / confirm-reject control for one owing row.
//
//   * The player who owes (viewerOwnsRow): "I've paid" → pending pill with Undo.
//   * The admin, when a claim is pending: "Says paid 2h ago" + Confirm / Reject.
//   * Anyone else, or once the row is settled: renders nothing.
//
// Confirming broadcasts a settlement toggle, so the row's Paid badge and the
// game's Settled badge (HistoryActions, which also fires the "Results are
// in" push) update without a reload.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Loader2, Undo2, X, HandCoins } from "lucide-react";
import { toast } from "sonner";
import {
  resolvePaymentClaim,
  submitPaymentClaim,
  withdrawPaymentClaim,
  type PaymentClaim,
} from "@/lib/payment-claims";
import { emitSettlementToggled, onSettlementToggled } from "@/lib/settlement-events";
import { getLiveGameIdIfFresh } from "@/lib/live-game-store";
import { notifyGameSettled } from "@/lib/settlements-db";
import { formatCurrency } from "@/lib/format";

type Props = {
  gameId: string;
  playerName: string;
  amountPence: number;
  /** The pending claim for this row, if any (server-rendered). */
  initialClaim: PaymentClaim | null;
  viewerOwnsRow: boolean;
  isAdmin: boolean;
  initialSettled: boolean;
  /** Compact chip sizing for tight rows. */
  size?: "sm" | "md";
  /** Called after any change. Defaults to router.refresh(). */
  onChanged?: () => void;
};

function ago(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const m = Math.floor(ms / 60_000);
  if (!Number.isFinite(m) || m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function PaymentClaimControl({
  gameId,
  playerName,
  amountPence,
  initialClaim,
  viewerOwnsRow,
  isAdmin,
  initialSettled,
  size = "sm",
  onChanged,
}: Props) {
  const router = useRouter();
  const [claim, setClaim] = useState<PaymentClaim | null>(initialClaim);
  const [settled, setSettled] = useState(initialSettled);
  const [busy, setBusy] = useState<null | "claim" | "undo" | "confirm" | "reject">(null);
  const [since, setSince] = useState<string | null>(null);

  // Re-sync when the server re-renders with fresh props (router.refresh).
  const [prevProps, setPrevProps] = useState({ initialClaim, initialSettled });
  if (prevProps.initialClaim !== initialClaim || prevProps.initialSettled !== initialSettled) {
    setPrevProps({ initialClaim, initialSettled });
    setClaim(initialClaim);
    setSettled(initialSettled);
  }

  // Relative time only after mount (avoids hydration mismatch).
  useEffect(() => {
    if (!claim) return;
    const tick = () => setSince(ago(claim.createdAt));
    const t = setTimeout(tick, 0);
    const iv = setInterval(tick, 60_000);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, [claim]);

  useEffect(() => {
    return onSettlementToggled((d) => {
      if (d.gameId !== gameId) return;
      if (d.playerName === "") setSettled(false);
      else if (d.playerName.toLowerCase() === playerName.toLowerCase()) setSettled(d.settled);
    });
  }, [gameId, playerName]);

  const changed = () => (onChanged ? onChanged() : router.refresh());

  if (settled) return null;

  const chip = size === "md" ? "px-3 py-1.5 text-xs" : "px-2 py-1 text-[10px]";
  const base = `inline-flex items-center gap-1 rounded-md font-black tracking-widest uppercase border transition-colors disabled:opacity-60 shrink-0 ${chip}`;

  // ---- Admin: confirm / reject a pending claim --------------------------------
  if (isAdmin && claim) {
    const resolve = async (action: "confirm" | "reject") => {
      if (busy) return;
      setBusy(action);
      try {
        const res = await resolvePaymentClaim(claim.id, action);
        setClaim(null);
        if (action === "confirm") {
          setSettled(true);
          emitSettlementToggled({ gameId, playerName, settled: true });
          toast.success(`${playerName}'s payment confirmed.`);
          // On the game page HistoryActions fires this from the toggle event;
          // elsewhere (no listener) we fire it here. The server is idempotent.
          if (res.gameFullySettled && !onChanged && !getLiveGameIdIfFresh()) {
            notifyGameSettled(gameId);
          }
        } else {
          toast(`${playerName}'s claim rejected. They've been told.`);
        }
        changed();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't update the claim.");
      } finally {
        setBusy(null);
      }
    };
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest uppercase text-amber-300">
          <Clock size={10} />
          Says paid{since ? ` ${since}` : ""}
        </span>
        <button
          type="button"
          onClick={() => resolve("confirm")}
          disabled={busy !== null}
          aria-label={`Confirm ${playerName}'s payment of ${formatCurrency(amountPence / 100)}`}
          className={`${base} text-[#39FF14] bg-[#39FF14]/15 border-[#39FF14]/40 hover:bg-[#39FF14]/25 hover:shadow-[0_0_12px_rgba(57,255,20,0.25)]`}
        >
          {busy === "confirm" ? <Loader2 size={10} className="animate-spin" /> : <Check size={10} />}
          Confirm
        </button>
        <button
          type="button"
          onClick={() => resolve("reject")}
          disabled={busy !== null}
          aria-label={`Reject ${playerName}'s payment claim`}
          className={`${base} text-red-400 bg-red-500/10 border-red-500/30 hover:bg-red-500/20`}
        >
          {busy === "reject" ? <Loader2 size={10} className="animate-spin" /> : <X size={10} />}
          Reject
        </button>
      </div>
    );
  }

  if (!viewerOwnsRow) return null;

  // ---- Player: pending ------------------------------------------------------------
  if (claim) {
    const undo = async () => {
      if (busy) return;
      setBusy("undo");
      try {
        await withdrawPaymentClaim(claim.id);
        setClaim(null);
        changed();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Couldn't undo.");
      } finally {
        setBusy(null);
      }
    };
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        <span
          className={`${base} text-amber-300 bg-amber-400/10 border-amber-400/30`}
          title="Waiting for the host to confirm"
        >
          <Clock size={10} />
          Awaiting confirmation
        </span>
        <button
          type="button"
          onClick={undo}
          disabled={busy !== null}
          aria-label="Undo — I haven't paid yet"
          className={`${base} text-white/50 bg-white/5 border-white/10 hover:text-white hover:bg-white/10`}
        >
          {busy === "undo" ? <Loader2 size={10} className="animate-spin" /> : <Undo2 size={10} />}
          Undo
        </button>
      </div>
    );
  }

  // ---- Player: owes, nothing claimed yet ---------------------------------------------
  const claimPaid = async () => {
    if (busy) return;
    setBusy("claim");
    try {
      const res = await submitPaymentClaim(gameId, playerName);
      setClaim(res.claim);
      toast.success("Marked as paid — the host will confirm.");
      changed();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't mark as paid.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <button
      type="button"
      onClick={claimPaid}
      disabled={busy !== null}
      className={`${base} text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/40 hover:bg-[#39FF14]/20 hover:shadow-[0_0_14px_rgba(57,255,20,0.3)]`}
    >
      {busy === "claim" ? <Loader2 size={10} className="animate-spin" /> : <HandCoins size={10} />}
      I&apos;ve paid
    </button>
  );
}
