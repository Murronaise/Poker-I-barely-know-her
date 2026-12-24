"use client";

import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import type { LiveSyncStatus } from "@/lib/live-games-db";

// Tiny cloud-save status for the live game screen: a dot and one word. It
// sits in the Live Table header and stays dim on purpose. The owner's rule
// is no in-game distractions, so it never toasts or pulses on its own; a tap
// explains the status (phones have no hover for the `title` below), and a
// conflict's tap instead re-opens the "which copy?" prompt.

type View = { label: string; dot: string; title: string };

const timeOf = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function describe(status: LiveSyncStatus): View {
  switch (status.kind) {
    case "checking":
      return {
        label: "Checking",
        dot: "bg-cyan-300/60",
        title: "Checking this is the latest version of the table",
      };
    case "saved":
      return {
        label: "Saved",
        dot: "bg-[#39FF14]/80 shadow-[0_0_6px_rgba(57,255,20,0.6)]",
        title: status.at
          ? `Saved at ${timeOf(status.at)}. You can carry on from any phone.`
          : "Saved. You can carry on from any phone.",
      };
    case "saving":
      return {
        label: "Saving",
        dot: "bg-amber-300/70",
        title: "Saving what you just changed",
      };
    case "offline":
      return {
        label: "Offline",
        dot: "bg-white/30",
        title: "No signal. Everything's kept on this phone, and saves itself when you're back.",
      };
    case "retrying":
      return {
        label: "Retrying",
        dot: "bg-orange-400/80",
        title: "The last save didn't go through, so it's trying again. Everything's kept on this phone.",
      };
    case "device-only":
      return {
        label: "This phone only",
        dot: "bg-white/20",
        title:
          status.reason === "signed-out"
            ? "Log in as the host to save this table online. For now it's only on this phone."
            : status.reason === "forbidden"
              ? "Only a host can save a live table online. This is only on this phone."
              : "Saving online isn't working right now. It's kept on this phone.",
      };
    case "conflict":
      return {
        label: "Needs you",
        dot: "bg-amber-400",
        title:
          status.reason === "ended-elsewhere"
            ? "This night was ended on another phone. Tap to choose what to do."
            : "Another phone changed this table. Tap to choose what to keep.",
      };
  }
}

export default function LiveGameSaveIndicator({
  status,
  onResolve,
}: {
  status: LiveSyncStatus;
  onResolve?: () => void;
}) {
  const view = describe(status);
  const clickable = status.kind === "conflict" && !!onResolve;
  // E3: a phone has no hover, so `title` (below) never surfaces on a touch
  // device — the backlog's actual complaint. Every non-conflict status is
  // tappable to show that same explanation as a toast; conflict is left
  // exactly as it was (it already does something meaningful on tap).
  const explain = () => toast(view.title, { duration: 4000 });

  const content = (
    <>
      <span
        aria-hidden
        className={`h-1.5 w-1.5 rounded-full shrink-0 transition-colors duration-700 ${view.dot}`}
      />
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={view.label}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          {view.label}
        </motion.span>
      </AnimatePresence>
    </>
  );

  const className = `inline-flex items-center gap-1.5 text-xs font-bold tracking-widest uppercase whitespace-nowrap ${
    clickable ? "text-amber-300/80 hover:text-amber-200 transition-colors" : "text-white/60"
  }`;

  return (
    <motion.span
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="inline-flex"
    >
      {clickable ? (
        <button type="button" onClick={onResolve} title={view.title} className={className}>
          {content}
        </button>
      ) : (
        <button
          type="button"
          onClick={explain}
          title={view.title}
          aria-live="polite"
          className={className}
        >
          {content}
        </button>
      )}
    </motion.span>
  );
}
