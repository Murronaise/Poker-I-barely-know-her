"use client";

// Client half of the one-tap RSVP landing page (backlog F4). Reuses the
// existing /api/rsvp/quick endpoint as-is (the same one the service worker's
// notification action buttons call) — no verification/write logic is
// duplicated here.

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";

type Response = "yes" | "no";
type QuickRsvpReply = { ok: true; response: Response; dates: string[]; inCount: number | null };
type Status =
  | { kind: "idle" }
  | { kind: "submitting"; response: Response }
  | { kind: "done"; response: Response; inCount: number | null }
  | { kind: "error"; message: string };

export default function RsvpButtons({
  token,
  dateLabel,
  initialInCount,
}: {
  token: string;
  dateLabel: string;
  initialInCount: number | null;
}) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const submit = async (response: Response) => {
    setStatus({ kind: "submitting", response });
    try {
      const res = await fetch("/api/rsvp/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, response }),
      });
      const body = (await res.json().catch(() => null)) as
        | QuickRsvpReply
        | { ok: false; error: string }
        | null;
      if (!res.ok || !body?.ok) {
        setStatus({
          kind: "error",
          message:
            res.status === 410
              ? "That date's already passed, or the link is too old."
              : body && "error" in body
                ? body.error
                : "Something went wrong — try again.",
        });
        return;
      }
      setStatus({ kind: "done", response: body.response, inCount: body.inCount });
    } catch {
      setStatus({ kind: "error", message: "Couldn't reach the server — check your connection and try again." });
    }
  };

  if (status.kind === "done") {
    const isIn = status.response === "yes";
    return (
      <div className="animate-fade-up">
        {/* Rubber stamp across the stub */}
        <div className="animate-count-pop mb-4 flex justify-center">
          <div
            className={`-rotate-6 inline-flex items-center gap-2 rounded-xl border-[3px] border-double px-4 py-1.5 font-mono text-sm font-black uppercase tracking-[0.3em] ${
              isIn
                ? "border-[#39FF14] text-[#39FF14] shadow-[0_0_24px_rgba(57,255,20,0.3)] bg-[#39FF14]/[0.06]"
                : "border-white/50 text-white/70 bg-white/[0.04]"
            }`}
          >
            <Check size={18} strokeWidth={3} aria-hidden="true" />
            {isIn ? "Admitted" : "Seat released"}
          </div>
        </div>
        <p className={`text-xl font-black mb-1 ${isIn ? "text-[#39FF14]" : "text-white"}`}>
          {isIn ? "You're in!" : "Noted, see you next time"}
        </p>
        <p className="text-sm text-white/50 mb-6">
          {dateLabel}
          {status.inCount !== null ? ` · ${status.inCount} in so far` : ""}
        </p>
        <button
          type="button"
          onClick={() => submit(isIn ? "no" : "yes")}
          className="w-full min-h-12 rounded-2xl border border-dashed border-white/20 bg-white/[0.03] px-4 text-sm font-bold text-white/60 transition-colors hover:border-white/35 hover:bg-white/10 hover:text-white"
        >
          Changed your mind? Switch to {isIn ? "I'm out" : "I'm in"}
        </button>
      </div>
    );
  }

  const submitting = status.kind === "submitting" ? status.response : null;

  return (
    <div>
      <p className="mb-4 font-mono text-[11px] font-bold uppercase tracking-[0.35em] text-white/55">
        Are you in?
      </p>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          disabled={status.kind === "submitting"}
          onClick={() => submit("yes")}
          className="group relative w-full min-h-14 overflow-hidden rounded-2xl bg-[#39FF14] text-black font-black uppercase tracking-widest text-base flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(57,255,20,0.25)] transition-[box-shadow,transform] hover:shadow-[0_0_36px_rgba(57,255,20,0.45)] active:scale-[0.98] disabled:opacity-60"
        >
          {/* Sheen sweep */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/40 to-transparent transition-transform duration-700 group-hover:translate-x-[300%]"
          />
          {submitting === "yes" ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : "I'm in"}
        </button>
        <button
          type="button"
          disabled={status.kind === "submitting"}
          onClick={() => submit("no")}
          className="w-full min-h-14 rounded-2xl bg-white/5 border border-white/15 text-white/70 font-black uppercase tracking-widest text-base flex items-center justify-center gap-2 transition-[background-color,transform] hover:bg-white/10 active:scale-[0.98] disabled:opacity-60"
        >
          {submitting === "no" ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : "I'm out"}
        </button>
      </div>

      {status.kind === "error" && (
        <p role="alert" className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {status.message}
        </p>
      )}
    </div>
  );
}
