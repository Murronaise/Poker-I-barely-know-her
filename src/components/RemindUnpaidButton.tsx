"use client";

// Admin "Remind unpaid" on a game's Payments tab. Same flow as "Send push
// reminder" on /games/poll: a dry run first, then a confirm dialog with the
// count (and who isn't on the app), then the send, with a toast for the result.
// Server side: /api/push/payment-reminder.

import { useState } from "react";
import { Bell, Loader2 } from "lucide-react";
import { toast } from "sonner";

type Counts = {
  recipients: number;
  unpaid: number;
  notReachable: string[];
  recentlySentAt: string | null;
};

type ReminderResponse = Partial<Counts> & {
  ok?: boolean;
  error?: string;
  sent?: number;
  canForce?: boolean;
  errors?: string[];
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export default function RemindUnpaidButton({ gameId, unpaidCount }: { gameId: string; unpaidCount: number }) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Counts | null>(null);

  // Nobody left to chase on this game.
  if (unpaidCount <= 0) return null;

  const call = async (payload: { dryRun?: boolean; force?: boolean }) => {
    const res = await fetch("/api/push/payment-reminder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameId, ...payload }),
    });
    const json = (await res.json().catch(() => ({}))) as ReminderResponse;
    return { res, json };
  };

  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { res, json } = await call({ dryRun: true });
      if (!res.ok) throw new Error(json.error ?? "Couldn't check who to remind.");
      const notReachable = json.notReachable ?? [];
      if ((json.unpaid ?? 0) === 0) {
        toast.info("Nobody is unpaid on this game.");
        return;
      }
      if ((json.recipients ?? 0) === 0) {
        toast.info(
          `None of the ${json.unpaid} unpaid players have the app. Chase on WhatsApp: ${notReachable.join(", ")}`,
        );
        return;
      }
      setConfirm({
        recipients: json.recipients ?? 0,
        unpaid: json.unpaid ?? 0,
        notReachable,
        recentlySentAt: json.recentlySentAt ?? null,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't check who to remind.");
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!confirm) return;
    const pending = confirm;
    setConfirm(null);
    setBusy(true);
    try {
      // If a reminder already went out, the dialog said "send anyway".
      const { res, json } = await call({ force: pending.recentlySentAt != null });
      if (res.status === 409 && json.canForce) {
        // Someone sent one since the dry run: offer to send anyway.
        toast.warning("A reminder for this game already went out in the last 12 hours.");
        setConfirm({ ...pending, recentlySentAt: json.recentlySentAt ?? new Date().toISOString() });
        return;
      }
      if (!res.ok) throw new Error(json.error ?? "Couldn't send the reminder.");
      const sent = json.sent ?? 0;
      if (sent === 0) {
        toast.error(json.errors?.[0] ?? "No notifications were delivered.");
        return;
      }
      const missing = json.notReachable ?? [];
      toast.success(
        `Reminder sent to ${sent} device${sent === 1 ? "" : "s"}.` +
          (missing.length > 0 ? ` Not on the app: ${missing.join(", ")}.` : ""),
      );
      if (json.errors?.length) toast.warning(`Some notifications failed: ${json.errors[0]}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reminder.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-[#39FF14]/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] font-bold text-xs uppercase transition-all disabled:opacity-50"
        title="Push a reminder to the players who haven't paid for this game"
      >
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Bell size={13} />}
        Remind unpaid
      </button>

      {confirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
          onClick={() => setConfirm(null)}
        >
          <div
            className="w-full max-w-sm bg-[#0E1117] border border-white/10 rounded-2xl p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Confirm payment reminder"
          >
            <p className="font-bold mb-1">
              Send a reminder to {confirm.recipients} {plural(confirm.recipients, "player", "players")}?
            </p>
            {confirm.notReachable.length > 0 && (
              <p className="text-white/60 text-sm mb-1">Not on the app: {confirm.notReachable.join(", ")}</p>
            )}
            {confirm.recentlySentAt && (
              <p className="text-yellow-400/80 text-sm mb-1">
                A reminder for this game already went out in the last 12 hours.
              </p>
            )}
            <div className="flex gap-2 mt-3">
              <button
                type="button"
                onClick={() => setConfirm(null)}
                className="flex-1 px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-white/70 font-bold text-xs uppercase"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={send}
                className="flex-1 px-3 py-2.5 rounded-lg bg-[#39FF14]/15 hover:bg-[#39FF14]/25 border border-[#39FF14]/40 text-[#39FF14] font-bold text-xs uppercase"
              >
                {confirm.recentlySentAt ? "Send anyway" : "Send"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
