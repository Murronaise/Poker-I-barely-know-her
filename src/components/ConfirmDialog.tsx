"use client";

// "Are you sure?" in the app's own style, instead of the browser's plain grey
// pop-up. Used the same way:
//
//   if (!(await askToConfirm({ title: "Log out?", confirmLabel: "Log out" }))) return;
//
// <ConfirmHost> draws it, and is mounted once in the root layout.

import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "@/lib/groups/nav";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, HelpCircle } from "@/components/icons";
import { hasNoRealEmail } from "@/lib/no-email";

export type ConfirmOptions = {
  title: string;
  /** What will happen, and whether it can be undone. */
  body?: ReactNode;
  /** The button that goes ahead. Name the action ("Log out"), not "OK". */
  confirmLabel: string;
  cancelLabel?: string;
  /** "danger" (red) for anything that removes or undoes something. */
  tone?: "danger" | "normal";
};

/** Logging out is one tap from the menu, so it's always asked. */
export const logOutQuestion = (email: string | null | undefined): ConfirmOptions => ({
  title: "Log out?",
  body: `${
    hasNoRealEmail(email)
      ? "You came in with a link, so you’ll need a new one from your host to get back in."
      : "You’ll need your password to get back in."
  } If this phone gets alerts, they’ll be switched off too.`,
  confirmLabel: "Log out",
  cancelLabel: "Stay logged in",
  tone: "danger",
});

const TONES = {
  danger: {
    border: "border-red-500/30",
    icon: "border-red-400/30 bg-red-400/10 text-red-400",
    button:
      "border-red-500/50 bg-red-500/20 text-red-300 hover:bg-red-500/30 hover:shadow-[0_0_20px_rgba(255,111,97,0.35)]",
  },
  normal: {
    border: "border-[#7DFF62]/30",
    icon: "border-[#7DFF62]/30 bg-[#7DFF62]/10 text-[#7DFF62]",
    button:
      "border-[#7DFF62]/50 bg-[#7DFF62]/15 text-[#7DFF62] hover:bg-[#7DFF62]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.35)]",
  },
} as const;

function ConfirmDialog({ options, onAnswer }: { options: ConfirmOptions; onAnswer: (yes: boolean) => void }) {
  const { title, body, confirmLabel, cancelLabel = "Cancel", tone = "normal" } = options;
  const look = TONES[tone];
  const id = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // Start on Cancel, so a stray Enter never goes ahead; then hand focus back.
    const before = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => before?.focus?.();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onAnswer(false);
      } else if (e.key === "Tab") {
        // Two buttons: Tab goes back and forth between them.
        e.preventDefault();
        const next = document.activeElement === cancelRef.current ? confirmRef.current : cancelRef.current;
        next?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onAnswer]);

  const Icon = tone === "danger" ? AlertTriangle : HelpCircle;
  return (
    <motion.div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      aria-describedby={body ? `${id}-body` : undefined}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/80 p-5 backdrop-blur-md"
      onClick={(e) => {
        e.stopPropagation();
        onAnswer(false);
      }}
    >
      <motion.div
        initial={{ scale: 0.94, y: 12 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.97, y: 6 }}
        transition={{ type: "spring", damping: 24, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-3xl border bg-[#070909] p-6 shadow-[0_0_50px_rgba(0,0,0,0.6)] ${look.border}`}
      >
        <div className={`mb-4 inline-flex rounded-xl border p-2.5 ${look.icon}`}>
          <Icon size={22} aria-hidden="true" />
        </div>
        <h2 id={`${id}-title`} className="text-xl font-black tracking-tight text-white text-balance">
          {title}
        </h2>
        {body && (
          <div id={`${id}-body`} className="mt-2 text-base leading-relaxed text-white/70">
            {body}
          </div>
        )}
        <div className="mt-6 grid grid-cols-2 gap-2.5">
          <button
            ref={cancelRef}
            type="button"
            onClick={() => onAnswer(false)}
            className="min-h-12 rounded-xl border border-white/15 bg-white/5 px-3 text-sm font-bold text-white/80 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onAnswer(true)}
            className={`min-h-12 rounded-xl border px-3 text-sm font-black transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${look.button}`}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

type Question = { options: ConfirmOptions; resolve: (yes: boolean) => void };

let question: Question | null = null;
let notify: (() => void) | null = null;

function setQuestion(next: Question | null) {
  question = next;
  notify?.();
}

function answer(yes: boolean) {
  const asked = question;
  setQuestion(null);
  asked?.resolve(yes);
}

/** Opens the dialog; true if they went ahead. A second question closes the first as a "no". */
export function askToConfirm(options: ConfirmOptions): Promise<boolean> {
  // Not on screen (it's always in the layout, so this is belt and braces).
  if (!notify) return Promise.resolve(window.confirm(options.title));
  question?.resolve(false);
  return new Promise((resolve) => setQuestion({ options, resolve }));
}

const subscribe = (listener: () => void) => {
  notify = listener;
  return () => {
    notify = null;
  };
};

export default function ConfirmHost() {
  const asked = useSyncExternalStore(subscribe, () => question, () => null);

  // Moved to another page mid-question: that's a no.
  const pathname = usePathname();
  useEffect(() => () => answer(false), [pathname]);

  return (
    <AnimatePresence>
      {asked && <ConfirmDialog key={asked.options.title} options={asked.options} onAnswer={answer} />}
    </AnimatePresence>
  );
}
