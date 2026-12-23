"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Bug, CheckCircle2, Lightbulb, MessageCircle, MessageSquarePlus, Send, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import {
  CATEGORY_LABELS,
  FEEDBACK_CATEGORIES,
  FEEDBACK_MAX_LENGTH,
  type FeedbackCategory,
} from "@/lib/feedback";

const CATEGORY_ICONS: Record<FeedbackCategory, LucideIcon> = {
  bug: Bug,
  idea: Lightbulb,
  other: MessageCircle,
};

/**
 * "Send feedback": a short bottom sheet (centred modal on desktop) opened
 * from the More / account menu. Free-text message (required) plus an optional
 * Bug / Idea / Other tag. Feedback is named: the host sees who sent it, and
 * the sheet says so up front. Posts to /api/feedback.
 *
 * Rendered through a portal: the nav bar uses backdrop-filter, which would
 * otherwise make this `fixed` overlay position itself inside the bar.
 */
export default function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const [message, setMessage] = useState("");
  const [category, setCategory] = useState<FeedbackCategory | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [mounted, setMounted] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // Portals need the document, so wait until we're in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (mounted) textRef.current?.focus();
  }, [mounted]);

  // Close shortly after a successful send.
  useEffect(() => {
    if (!sent) return;
    const t = window.setTimeout(onClose, 1800);
    return () => window.clearTimeout(t);
  }, [sent, onClose]);

  const trimmed = message.trim();
  const canSend = trimmed.length > 0 && !sending;

  const send = async () => {
    if (!canSend) return;
    setSending(true);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, category }),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Couldn't send that. Please try again.");
      setSent(true);
    } catch (err) {
      // Keep what they typed so a flaky signal doesn't cost them the message.
      toast.error(err instanceof TypeError ? "No connection. Your message is still here, try again." : err instanceof Error ? err.message : "Couldn't send that. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (!mounted) return null;

  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      data-still="feedback"
      className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-end md:items-center justify-center md:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0.8 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full md:max-w-lg bg-[#0E1117] border border-white/10 rounded-t-3xl md:rounded-3xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-10px_50px_rgba(0,0,0,0.6)] relative max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 text-white/60 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
        >
          <X size={20} />
        </button>

        {sent ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <CheckCircle2 size={44} className="text-[#39FF14]" aria-hidden="true" />
            <h2 id="feedback-title" className="text-lg font-black uppercase tracking-widest">
              Sent, thanks!
            </h2>
            <p className="text-sm text-white/60">The host has been told and will read it.</p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 pr-10">
              <div className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border bg-[#39FF14]/10 border-[#39FF14]/30">
                <MessageSquarePlus size={20} className="text-[#39FF14]" aria-hidden="true" />
              </div>
              <h2 id="feedback-title" className="text-base font-black uppercase tracking-widest">
                Send feedback
              </h2>
            </div>
            <p className="mt-3 text-sm text-white/60">
              Found a bug, or got an idea? Tell the host. Your name goes with it, so they can ask
              what you meant.
            </p>

            <label htmlFor="feedback-message" className="sr-only">
              Your message
            </label>
            <textarea
              id="feedback-message"
              ref={textRef}
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, FEEDBACK_MAX_LENGTH))}
              rows={5}
              maxLength={FEEDBACK_MAX_LENGTH}
              placeholder="What's on your mind?"
              className="mt-4 w-full resize-none rounded-xl bg-white/5 border border-white/10 focus:border-[#39FF14]/50 focus:outline-none px-3.5 py-3 text-base text-white placeholder:text-white/50"
            />
            <p className="mt-1 text-right text-xs text-white/50" aria-hidden="true">
              {message.length} / {FEEDBACK_MAX_LENGTH}
            </p>

            <fieldset className="mt-3">
              <legend className="text-xs font-black tracking-widest uppercase text-white/55 mb-2">
                What kind? <span className="normal-case tracking-normal font-semibold">(optional)</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_CATEGORIES.map((c) => {
                  const Icon = CATEGORY_ICONS[c];
                  const on = category === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setCategory(on ? null : c)}
                      className={`min-h-11 inline-flex items-center gap-2 px-4 rounded-xl border text-sm font-black transition-colors ${
                        on
                          ? "border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14]"
                          : "border-white/10 bg-white/5 text-white/70 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      <Icon size={15} aria-hidden="true" />
                      {CATEGORY_LABELS[c]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={send}
              disabled={!canSend}
              className="mt-5 w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-xl bg-[#39FF14] text-black font-black uppercase tracking-wide text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-shadow"
            >
              <Send size={16} aria-hidden="true" />
              {sending ? "Sending…" : "Send"}
            </button>
          </>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
