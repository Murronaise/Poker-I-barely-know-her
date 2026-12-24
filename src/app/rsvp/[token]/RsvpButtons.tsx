"use client";

// Client half of the one-tap RSVP landing page (backlog F4). Posts to
// /api/rsvp/quick (the same endpoint the service worker's notification action
// buttons call) — no verification/write logic is duplicated here.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { plainError } from "@/lib/plain-error";

type Response = "yes" | "no";
type QuickRsvpReply = { ok: true; response: Response; dates: string[]; inCount: number | null; told: string | null };
type Status =
  | { kind: "idle" }
  | { kind: "submitting"; response: Response }
  /** `told` is "Toby will be told.", when they've just pulled out of a locked-in night. */
  | { kind: "done"; response: Response; inCount: number | null; told: string | null }
  | { kind: "error"; message: string };

/** One answer (and its saving state). `date` limits it to that night. */
function useQuickRsvp(token: string, date?: string) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  const submit = async (response: Response) => {
    setStatus({ kind: "submitting", response });
    try {
      const res = await askSite("/api/rsvp/quick", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, response, date }),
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
              : plainError(body && "error" in body ? body.error : "", "That didn't work. Try again."),
        });
        return;
      }
      setStatus({ kind: "done", response: body.response, inCount: body.inCount, told: body.told });
    } catch {
      setStatus({ kind: "error", message: "That didn't send. Check your signal and try again." });
    }
  };

  return { status, submit };
}

/** One night's row on a link covering several. */
export function NightRsvp({
  token,
  date,
  dateLabel,
  startTime,
  initialInCount,
}: {
  token: string;
  date: string;
  dateLabel: string;
  startTime: string;
  initialInCount: number | null;
}) {
  const { status, submit } = useQuickRsvp(token, date);
  // The last saved answer stays highlighted while a change is being sent.
  const [saved, setSaved] = useState<{ response: Response; inCount: number | null } | null>(null);
  if (status.kind === "done" && (saved?.response !== status.response || saved.inCount !== status.inCount)) {
    setSaved({ response: status.response, inCount: status.inCount });
  }
  const inCount = saved?.inCount ?? initialInCount;
  const submitting = status.kind === "submitting" ? status.response : null;

  const choice = (response: Response, label: string, on: string) => (
    <button
      type="button"
      disabled={submitting !== null}
      aria-pressed={saved?.response === response}
      aria-label={`${label}, ${dateLabel}`}
      onClick={() => submit(response)}
      className={`min-h-12 rounded-2xl border text-sm font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-[background-color,box-shadow,transform] active:scale-[0.98] disabled:opacity-60 ${
        saved?.response === response ? on : "border-white/15 bg-white/5 text-white/70 hover:bg-white/10"
      }`}
    >
      {submitting === response ? (
        <Loader2 size={18} className="animate-spin" aria-hidden="true" />
      ) : (
        <>
          {saved?.response === response && <Check size={16} strokeWidth={3} aria-hidden="true" />}
          {label}
        </>
      )}
    </button>
  );

  return (
    <div>
      <p className="text-base font-black leading-tight text-white">{dateLabel}</p>
      <p className="mt-1 text-xs font-bold uppercase tracking-[0.16em] text-white/55">
        Doors {startTime || "TBC"} · Seats taken{" "}
        <span className="text-[#39FF14] tabular-nums">{inCount ?? "–"}</span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {choice("yes", "In", "border-[#39FF14] bg-[#39FF14] text-black shadow-[0_0_24px_rgba(57,255,20,0.3)]")}
        {choice("no", "Can't", "border-white/50 bg-white/15 text-white")}
      </div>
      {status.kind === "done" && status.told && (
        <p role="status" className="mt-3 text-sm text-white/60">
          {status.told}
        </p>
      )}
      {status.kind === "error" && (
        <p role="alert" className="mt-3 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
          {status.message}
        </p>
      )}
    </div>
  );
}

export default function RsvpButtons({
  token,
  dateLabel,
  initialInCount,
}: {
  token: string;
  dateLabel: string;
  initialInCount: number | null;
}) {
  const { status, submit } = useQuickRsvp(token);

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
        <p className="text-sm text-white/60 mb-6">
          {dateLabel}
          {status.inCount !== null ? ` · ${status.inCount} in so far` : ""}
          {status.told && <span className="mt-1 block">{status.told}</span>}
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
      <p className="mb-4 font-mono text-xs font-bold uppercase tracking-[0.25em] text-white/65">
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
