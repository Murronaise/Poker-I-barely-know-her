"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ChevronLeft, Coins } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import ChipRows from "@/components/ChipRows";
import { stackPence, type ChipDenom } from "@/lib/chip-count";
import {
  claimsMatch,
  describeChipBreakdown,
  type ChipCountMap,
  type ChipRequestClaim,
} from "@/lib/chip-requests";
import {
  confirmChipCountRequest,
  fetchDeclinedCount,
  rejectChipCountRequest,
  type ChipCountRequestRow,
} from "@/lib/chip-requests-db";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useMyIdentity } from "@/lib/my-identity";
import { formatMoneyPence } from "@/lib/money";
import ToolSheet, { DO_IT } from "./ToolSheet";

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  return m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

/** One pending request in the list screen. */
function RequestRow({
  row,
  avatarUrl,
  onSelect,
}: {
  row: ChipCountRequestRow;
  avatarUrl?: string;
  onSelect: () => void;
}) {
  const summary =
    row.kind === "final_count" && "counts" in row.claimed
      ? formatMoneyPence(row.claimedTotalPence)
      : "giving" in row.claimed
        ? `${formatMoneyPence(row.claimedTotalPence)} of chips`
        : "";
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group relative overflow-hidden w-full flex items-center gap-3 pl-4 pr-3 py-2.5 rounded-xl border border-cyan-400/15 bg-[linear-gradient(160deg,rgb(var(--cloth)/0.35),rgba(0,0,0,0.4)_65%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_3px_0_rgba(0,0,0,0.45)] hover:border-cyan-400/40 hover:shadow-[0_0_16px_rgba(34,211,238,0.2)] active:translate-y-px text-left transition-[border-color,box-shadow,transform] before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-cyan-400 before:shadow-[0_0_10px_rgba(34,211,238,0.7)]"
    >
      <PlayerAvatar
        name={row.playerName}
        avatarUrl={avatarUrl}
        size={36}
        className="rounded-full border border-white/10 shrink-0 ring-2 ring-cyan-400/25 ring-offset-2 ring-offset-[#0a140e]"
      />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold truncate">{row.playerName}</p>
        <p className="text-xs text-white/60 truncate">
          <span className="font-bold uppercase tracking-wide text-xs text-cyan-300/80">
            {row.kind === "final_count" ? "Cashing out" : "Swap"}
          </span>{" "}
          <span className="tabular-nums text-white/70">{summary}</span>
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-white/[0.08] bg-black/45 px-2 py-0.5 text-xs font-mono text-white/65 shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]">
        {ago(row.createdAt)}
      </span>
    </button>
  );
}

/**
 * Host-side chip-count requests: a live badge for pending requests on this
 * game, and the recount: see what they said, count the same chips, then say yes
 * or send it back.
 */
export default function ChipRequestsPanel({
  requests,
  openId = null,
  onOpenIdDone,
  onAnswered,
  chipSet,
  players,
  onApplyFinalCount,
  onApplyExchange,
}: {
  /** Every pending request for this game (usePendingChipRequests, read once by LiveGameBoard). */
  requests: ChipCountRequestRow[];
  /** Open straight at this request, from End Game's count-up. Leaving it then goes back there.
   *  Read once on mount: give the panel a new `key` to open a different one. */
  openId?: string | null;
  onOpenIdDone?: () => void;
  /** Said yes to, or sent back. */
  onAnswered: (id: string) => void;
  chipSet: ChipDenom[];
  players: { name: string; avatar_url?: string }[];
  /** Host's independent count matched the claim: set this player's cashOut (ChipCounter's applyChipCounts shape). */
  onApplyFinalCount: (playerName: string, hostCounts: ChipCountMap) => void;
  /** Host's independent count matched both sides: update the chip breakdown + log the "exchange" event. */
  onApplyExchange: (playerName: string, giving: ChipCountMap, receiving: ChipCountMap) => void;
}) {
  const identity = useMyIdentity();
  const [open, setOpen] = useState(openId !== null);
  const [selectedId, setSelectedId] = useState<string | null>(openId);
  const [hostCounts, setHostCounts] = useState<ChipCountMap>({});
  const [hostGiving, setHostGiving] = useState<ChipCountMap>({});
  const [hostReceiving, setHostReceiving] = useState<ChipCountMap>({});
  const [busy, setBusy] = useState(false);

  // A request can leave the pending list from under us (cancelled by the
  // player, or resolved from another tab) — `selected` naturally falls back
  // to null once its id is gone from `requests`, which is what drives the
  // list-vs-review render below, so no effect is needed to "go back".
  const selected = requests.find((r) => r.id === selectedId) ?? null;

  const [declinedCounts, setDeclinedCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    void (async () => {
      const client = createSupabaseBrowserClient();
      const n = await fetchDeclinedCount(client, selected.userId);
      if (!cancelled) setDeclinedCounts((m) => ({ ...m, [selected.userId]: n }));
    })();
    return () => {
      cancelled = true;
    };
  }, [selected]);
  const declinedCount = selected ? (declinedCounts[selected.userId] ?? null) : null;

  const selectRequest = (id: string) => {
    setSelectedId(id);
    setHostCounts({});
    setHostGiving({});
    setHostReceiving({});
  };

  const avatarFor = (name: string) => players.find((p) => p.name === name)?.avatar_url;

  const claimedCounts = selected && "counts" in selected.claimed ? selected.claimed.counts : null;
  const claimedGiving = selected && "giving" in selected.claimed ? selected.claimed.giving : null;
  const claimedReceiving = selected && "receiving" in selected.claimed ? selected.claimed.receiving : null;

  const finalMatches = claimedCounts ? claimsMatch(hostCounts, claimedCounts) : false;
  const exchangeMatches =
    claimedGiving && claimedReceiving ? claimsMatch(hostGiving, claimedGiving) && claimsMatch(hostReceiving, claimedReceiving) : false;
  const matches = selected?.kind === "final_count" ? finalMatches : exchangeMatches;
  const hostHasCounted =
    selected?.kind === "final_count"
      ? Object.keys(hostCounts).length > 0
      : Object.keys(hostGiving).length > 0 || Object.keys(hostReceiving).length > 0;

  const close = () => {
    setOpen(false);
    setSelectedId(null);
    onOpenIdDone?.();
  };
  /** Finished with one request: on to the others, or closed if that was the last or it was opened from the count-up. */
  const leaveRequest = () => {
    if (openId !== null || !requests.some((r) => r.id !== selectedId)) close();
    else setSelectedId(null);
  };

  const confirm = async () => {
    if (!selected || busy || !matches) return;
    setBusy(true);
    const client = createSupabaseBrowserClient();
    const resolvedBy = identity?.userId;
    if (!resolvedBy) {
      setBusy(false);
      return;
    }
    if (selected.kind === "final_count") {
      const resolved: ChipRequestClaim = { counts: hostCounts };
      const resolvedTotalPence = stackPence(chipSet, hostCounts);
      const result = await confirmChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
      if (result.ok) {
        onApplyFinalCount(selected.playerName, hostCounts);
        navigator.vibrate?.(10);
      } else {
        // Stay here, so the count isn't lost.
        toast.error(`Nothing was changed. ${result.error}`);
        setBusy(false);
        return;
      }
    } else {
      const resolved: ChipRequestClaim = { giving: hostGiving, receiving: hostReceiving };
      const resolvedTotalPence = stackPence(chipSet, hostGiving);
      const result = await confirmChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
      if (result.ok) {
        onApplyExchange(selected.playerName, hostGiving, hostReceiving);
        navigator.vibrate?.(10);
      } else {
        // Stay here, so the count isn't lost.
        toast.error(`Nothing was changed. ${result.error}`);
        setBusy(false);
        return;
      }
    }
    setBusy(false);
    onAnswered(selected.id);
    leaveRequest();
  };

  const decline = async () => {
    if (!selected || busy) return;
    setBusy(true);
    const client = createSupabaseBrowserClient();
    const resolvedBy = identity?.userId;
    if (!resolvedBy) {
      setBusy(false);
      return;
    }
    const resolved: ChipRequestClaim =
      selected.kind === "final_count" ? { counts: hostCounts } : { giving: hostGiving, receiving: hostReceiving };
    const resolvedTotalPence =
      selected.kind === "final_count" ? stackPence(chipSet, hostCounts) : stackPence(chipSet, hostGiving);
    const result = await rejectChipCountRequest(client, { id: selected.id, resolved, resolvedTotalPence, resolvedBy });
    setBusy(false);
    if (!result.ok) {
      toast.error(`That didn't send. ${result.error}`);
      return;
    }
    onAnswered(selected.id);
    leaveRequest();
  };

  if (requests.length === 0 && !open) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-xl border border-cyan-400/45 bg-[linear-gradient(180deg,rgba(34,211,238,0.18),rgba(34,211,238,0.06))] px-3 min-h-11 py-2 text-sm font-bold flex items-center justify-between gap-2 shrink-0 text-cyan-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_3px_0_rgba(0,0,0,0.5)] hover:border-cyan-400/70 hover:shadow-[0_0_20px_rgba(34,211,238,0.3)] active:translate-y-px transition-[border-color,box-shadow,transform]"
      >
        <span className="flex items-center gap-2 uppercase tracking-widest text-xs">
          <span aria-hidden className="relative flex w-2 h-2 shrink-0">
            <span className="absolute inset-0 rounded-full bg-cyan-400 animate-ping opacity-70" />
            <span className="relative w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]" />
          </span>
          <Coins size={14} />
          {requests.length === 1 ? "1 count to check" : `${requests.length} counts to check`}
        </span>
        <span className="shrink-0 rounded-full border border-cyan-400/30 bg-black/40 px-2 py-0.5 text-xs font-black uppercase tracking-wide shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]">
          Check
        </span>
      </button>

      {open && (
        <ToolSheet
          title={selected ? (selected.kind === "final_count" ? "Count their chips" : "Check the swap") : "Counts to check"}
          onClose={close}
          dock={
            selected ? (
              <div className="flex flex-col gap-2">
                {hostHasCounted && (
                  <p
                    role="status"
                    className={`flex items-center justify-center gap-2 text-base font-black ${matches ? "text-[#39FF14]" : "text-amber-300"}`}
                  >
                    {matches ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
                    {matches ? "You both got the same" : "Not the same yet"}
                  </p>
                )}
                <button type="button" disabled={!matches || busy} onClick={() => void confirm()} className={DO_IT}>
                  {selected.kind === "final_count"
                    ? matches
                      ? `Cash ${selected.playerName} out for ${formatMoneyPence(selected.claimedTotalPence)}`
                      : "Cash them out"
                    : "Swap them"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void decline()}
                  className="min-h-11 w-full rounded-xl text-sm font-bold text-red-300 transition-colors hover:bg-red-500/10 disabled:pointer-events-none disabled:opacity-40"
                >
                  Ask them to count again
                </button>
              </div>
            ) : undefined
          }
        >
          {!selected ? (
            <div className="flex flex-col gap-2">
              <p className="mb-1 text-[15px] text-white/75">
                {requests.length === 0 ? "Nothing waiting right now." : "Tap one, then count their chips yourself."}
              </p>
              {requests.map((r) => (
                <RequestRow key={r.id} row={r} avatarUrl={avatarFor(r.playerName)} onSelect={() => selectRequest(r.id)} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-3">
                <PlayerAvatar
                  name={selected.playerName}
                  avatarUrl={avatarFor(selected.playerName)}
                  size={48}
                  className="shrink-0 rounded-full border border-white/10 ring-2 ring-cyan-400/40"
                />
                <p className="min-w-0 flex-1 text-[15px] leading-snug text-white/75">
                  {claimedCounts ? (
                    <>
                      <b className="font-black text-white">{selected.playerName}</b> says{" "}
                      <b className="font-black tabular-nums text-[#39FF14]">{formatMoneyPence(selected.claimedTotalPence)}</b>
                      <span className="block text-sm">{describeChipBreakdown(chipSet, claimedCounts)}</span>
                    </>
                  ) : claimedGiving && claimedReceiving ? (
                    <>
                      <b className="font-black text-white">{selected.playerName}</b> has{" "}
                      <b className="text-white">{describeChipBreakdown(chipSet, claimedGiving)}</b> and wants{" "}
                      <b className="text-white">{describeChipBreakdown(chipSet, claimedReceiving)}</b>
                    </>
                  ) : null}
                </p>
                <button
                  type="button"
                  onClick={leaveRequest}
                  className="inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-xl px-1 text-sm font-bold text-white/70 hover:text-white"
                >
                  <ChevronLeft size={16} aria-hidden="true" /> Back
                </button>
              </div>

              {declinedCount !== null && declinedCount > 0 && (
                <p className="flex items-center gap-1.5 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[13px] font-bold text-amber-200">
                  <AlertTriangle size={14} aria-hidden="true" className="shrink-0" />
                  {declinedCount === 1 ? "They've miscounted once before." : `They've miscounted ${declinedCount} times before.`}
                </p>
              )}

              {selected.kind === "final_count" ? (
                <>
                  <h3 className="mt-1 text-base font-black">What do you make it?</h3>
                  <ChipRows label="Your count" set={chipSet} counts={hostCounts} onChange={setHostCounts} />
                </>
              ) : (
                <>
                  <h3 className="mt-1 text-base font-black">They hand over</h3>
                  <ChipRows label="They hand over" set={chipSet} counts={hostGiving} onChange={setHostGiving} />
                  <h3 className="mt-1 text-base font-black">They get back</h3>
                  <ChipRows label="They get back" set={chipSet} counts={hostReceiving} onChange={setHostReceiving} />
                </>
              )}
            </div>
          )}
        </ToolSheet>
      )}
    </>
  );
}
