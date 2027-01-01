"use client";

// "Buzz me when the blinds go up", for one game. Off unless they tap it, because
// the app doesn't otherwise send anything while people are playing. Hidden when
// they're not logged in, this browser can't get alerts, or the database isn't ready.

import { useEffect, useState } from "react";
import { BellRing } from "@/components/icons";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { usePushStatus } from "@/lib/use-push-status";
import { subscribeToPush } from "@/lib/web-push-client";

const ADDRESS = "/api/live/blind-alerts";

/** Where the blinds are, on the lock screen from the off. Each alert takes the last one's place, by its tag. */
async function putOnLockScreen(gameId: string, now: { title: string; body: string } | null) {
  const tag = `blinds:${gameId}`;
  try {
    const worker = await navigator.serviceWorker.ready;
    if (now) await worker.showNotification(now.title, { body: now.body, tag, silent: true, icon: "/icons/icon-192.png", badge: "/icons/badge-96.png", data: { url: `/games/${encodeURIComponent(gameId)}/watch` } });
    else (await worker.getNotifications({ tag })).forEach((n) => n.close());
  } catch {
    /* it'll be there from the next level */
  }
}

export default function BlindAlertSwitch({ gameId, compact = false }: { gameId: string; compact?: boolean }) {
  const { status, setStatus } = usePushStatus();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let gone = false;
    fetch(`${ADDRESS}?gameId=${encodeURIComponent(gameId)}`)
      .then((r) => r.json())
      .then((r: { ok?: boolean; on?: boolean }) => {
        if (!gone && r.ok) setOn(r.on === true);
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [gameId]);

  if (on === null || status === "checking" || status === "unsupported") return null;

  const flip = async () => {
    if (status === "needs-install") {
      toast("Add Poker Tracker to your Home Screen first, then you can get alerts.", { duration: 7000 });
      return;
    }
    setBusy(true);
    try {
      // Asking for permission has to come straight after the tap on an iPhone.
      if (!on && status !== "on") {
        const now = await subscribeToPush(createSupabaseBrowserClient());
        setStatus(now);
        if (now !== "on") {
          toast.error("Your phone's blocking alerts from Poker Tracker. Allow them in its settings, then try again.", { duration: 7000 });
          return;
        }
      }
      const res = await fetch(ADDRESS, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gameId, on: !on }) });
      const r = (await res.json()) as { ok?: boolean; error?: string; now?: { title: string; body: string } };
      if (!r.ok) throw new Error(r.error);
      setOn(!on);
      void putOnLockScreen(gameId, on ? null : (r.now ?? null));
    } catch (err) {
      toast.error(err instanceof Error && err.message && !(err instanceof TypeError) && !(err instanceof SyntaxError) ? err.message : "That didn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={() => void flip()}
      className={`flex w-full items-center gap-3 text-left text-white disabled:opacity-60 ${compact ? "mt-2 min-h-12" : "min-h-14 rounded-2xl border border-white/15 bg-[#15171A]/95 px-4 py-3 transition-colors hover:border-cyan-300/40"}`}
    >
      {!compact && <BellRing size={20} aria-hidden className={`shrink-0 ${on ? "text-[#7DFF62]" : "text-white/60"}`} />}
      <span className="min-w-0 flex-1">
        <b className={`block leading-tight ${compact ? "text-[15px]" : "text-base"}`}>{compact ? "Buzz this phone too" : "Tell me when the blinds go up"}</b>
        <span className="mt-0.5 block text-sm leading-snug text-white/65">{on ? "They're on your lock screen, and it buzzes when they go up" : "Works even when it's locked. This game only."}</span>
      </span>
      <span aria-hidden className={`relative shrink-0 rounded-full border transition-colors ${compact ? "h-6 w-10" : "h-7 w-12"} ${on ? "border-[#7DFF62]/60 bg-[#7DFF62]/30" : "border-white/15 bg-white/10"}`}>
        <span className={`absolute top-0.5 rounded-full transition-all ${compact ? "h-4.5 w-4.5" : "h-5.5 w-5.5"} ${on ? `${compact ? "left-[18px]" : "left-[1.35rem]"} bg-[#7DFF62]` : "left-0.5 bg-white/50"}`} />
      </span>
    </button>
  );
}
