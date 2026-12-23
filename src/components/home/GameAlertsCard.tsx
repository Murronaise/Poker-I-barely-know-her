"use client";

// One-time "Turn on game alerts" card for the Home dashboard (backlog F1):
// only 1 phone was registered for push, so auto-confirm, reminders and RSVP
// buttons reached almost nobody. Shown to a signed-in player whose push
// status is actionable ("off" or "needs-install"); hidden once it's "on",
// "denied" (nagging won't help — they already said no), "unsupported", or
// still being checked.
//
// Dismissing (the X) hides it on this device for good (localStorage) — the
// same "Turn on notifications" flow stays available any time on the Account
// page (src/components/NotificationSettings.tsx). Both share the subscribe
// flow and status check via src/lib/web-push-client.ts and
// src/lib/use-push-status.ts, so this card is not a second implementation.

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Bell, ChevronDown, Smartphone, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { subscribeToPush } from "@/lib/web-push-client";
import { usePushStatus } from "@/lib/use-push-status";
import { useRemembered } from "@/lib/use-remembered";
import { CONSOLE_PANEL, ConsoleRail, ConsoleTag, ConsoleTile } from "./console-kit";

const DISMISS_KEY = "pt:gameAlertsCardDismissed";

function readDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

export default function GameAlertsCard() {
  const supabase = createSupabaseBrowserClient();
  const { status, setStatus } = usePushStatus();
  // Starts true (hidden) so a dismissed card never flashes on screen before
  // the localStorage check below resolves on mount.
  const [dismissed, setDismissed] = useRemembered("alerts card dismissed", true);
  const [checked, setChecked] = useRemembered("alerts card checked", false);
  const [showSteps, setShowSteps] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Browser-only localStorage read; deferred so it never runs during
    // SSR/hydration (same pattern as the push-status check above).
    const id = window.setTimeout(() => {
      setDismissed(readDismissed());
      setChecked(true);
    }, 0);
    return () => window.clearTimeout(id);
  }, [setDismissed, setChecked]);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore — worst case it reappears on this device next visit
    }
    setDismissed(true);
  };

  const actionable = status === "off" || status === "needs-install";
  if (!checked || dismissed || !actionable) return null;

  const turnOn = async () => {
    // iOS in a browser tab can't subscribe at all yet — open the steps
    // instead of attempting a subscribe that has nothing to attach to.
    if (status === "needs-install") {
      setShowSteps(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await subscribeToPush(supabase);
      setStatus(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't turn on alerts.");
      setStatus("off");
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div
      data-game-alerts-card
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className={`${CONSOLE_PANEL} pl-5 pr-4 py-4 md:p-5 md:pl-6 bg-white/5 border-[#39FF14]/25 shadow-[0_0_20px_rgba(57,255,20,0.12)]`}
    >
      <ConsoleRail tone="green" />
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-md text-white/55 hover:text-white transition-colors"
      >
        <X size={16} aria-hidden="true" />
      </button>

      <div className="flex items-start gap-3 pr-6">
        <ConsoleTile tone="green">
          <Bell size={20} className="text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.6)]" aria-hidden="true" />
        </ConsoleTile>
        <div className="flex-1 min-w-0">
          <ConsoleTag tone="grey">
            Alerts <span className="text-white/60">· off</span>
          </ConsoleTag>
          <h2 className="mt-1 font-black uppercase tracking-wide text-base">Turn on game alerts</h2>
          <p className="text-sm text-white/60 mt-1 leading-relaxed">
            Get told the moment a night&apos;s confirmed, plus reminders and RSVP prompts — no more chasing
            people on WhatsApp.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => void turnOn()}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 w-full min-h-11 px-4 rounded-xl border border-[#39FF14]/50 bg-[#39FF14]/15 hover:bg-[#39FF14]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.35)] text-[#39FF14] font-mono font-bold tracking-[0.18em] uppercase text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Bell size={16} aria-hidden="true" />
          {busy ? "Turning on..." : "Turn on alerts"}
        </button>
        <button
          type="button"
          onClick={() => setShowSteps((v) => !v)}
          aria-expanded={showSteps}
          className="text-xs text-white/55 hover:text-white/60 underline underline-offset-2 self-center mt-1 inline-flex items-center gap-1 transition-colors"
        >
          On iPhone? Here&apos;s how
          <ChevronDown
            size={12}
            aria-hidden="true"
            className={`transition-transform ${showSteps ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {showSteps && (
        <div className="mt-3 pt-3 border-t border-dashed border-white/10 text-xs text-white/60 space-y-1.5">
          <p className="flex items-center gap-1.5 font-mono font-bold tracking-[0.18em] uppercase text-white/55 mb-1">
            <Smartphone size={12} className="text-[#39FF14]" aria-hidden="true" />
            iPhone needs the app installed first
          </p>
          <p>
            1. Tap <span className="text-white/70 font-bold">Share</span> (in Safari&apos;s toolbar — top or
            bottom, wherever your address bar is), then{" "}
            <span className="text-white/70 font-bold">Add to Home Screen</span>.
          </p>
          <p>2. Open it from the home screen icon (not Safari).</p>
          <p>
            3. Tap <span className="text-white/70 font-bold">Turn on alerts</span> above again, then Allow.
          </p>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-semibold text-red-400 mt-3">
          {error}
        </p>
      )}

      <p className="text-xs text-white/60 mt-3">
        Dismissing hides it, and it won&apos;t come back — you can still turn alerts on later from your
        profile.
      </p>
    </motion.div>
  );
}
