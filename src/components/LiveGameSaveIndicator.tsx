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
        label: "Syncing",
        dot: "bg-cyan-300/60",
        title: "Checking the cloud copy of this game",
      };
    case "saved":
      return {
        label: "Saved",
        dot: "bg-[#39FF14]/80 shadow-[0_0_6px_rgba(57,255,20,0.6)]",
        title: status.at
          ? `Saved to the cloud at ${timeOf(status.at)}`
          : "Saved to the cloud",
      };
    case "saving":
      return {
        label: "Saving",
        dot: "bg-amber-300/70",
        title: "Saving the latest changes to the cloud",
      };
    case "offline":
      return {
        label: "Offline",
        dot: "bg-white/30",
        title: "Offline. Changes are kept on this device and sync when you reconnect.",
      };
    case "retrying":
      return {
        label: "Retrying",
        dot: "bg-orange-400/80",
        title: "Couldn't reach the cloud. Changes are kept on this device; retrying.",
      };
    case "device-only":
      return {
        label: "On device",
        dot: "bg-white/20",
        title:
          status.reason === "signed-out"
            ? "Sign in as the admin to back this game up to the cloud. It's saved on this device."
            : status.reason === "forbidden"
              ? "Only the admin can back up live games. It's saved on this device."
              : "Cloud backup isn't available right now. It's saved on this device.",
      };
    case "conflict":
      return {
        label: "Sync paused",
        dot: "bg-amber-400",
        title:
          status.reason === "ended-elsewhere"
            ? "This game was ended on another device. Click to choose what to do."
            : "This game was changed on another device. Click to choose which copy to keep.",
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

  const className = `inline-flex items-center gap-1.5 text-[10px] font-bold tracking-widest uppercase whitespace-nowrap ${
    clickable ? "text-amber-300/80 hover:text-amber-200 transition-colors" : "text-white/35"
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
