"use client";

// Client half of the one-tap RSVP landing page (backlog F4). Posts to
// /api/rsvp/quick (the same endpoint the service worker's notification action
// buttons call) — no verification/write logic is duplicated here.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { Check, Loader2 } from "@/components/icons";
import { GO, PLAIN, choice } from "@/components/vault/kit";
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

  const answer = (response: Response, label: string) => (
    <button
      type="button"
      disabled={submitting !== null}
      aria-pressed={saved?.response === response}
      aria-label={`${label}, ${dateLabel}`}
      onClick={() => submit(response)}
      className={`${choice(saved?.response === response)} flex min-h-12 items-center justify-center gap-2 !text-[17px]`}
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
      <p className="text-[19px] font-bold leading-tight">{dateLabel}</p>
      <p className="mt-1 text-[15px] text-[#C9C4B8]">
        Doors {startTime || "TBC"}, seats taken{" "}
        <span className="font-bold text-white tabular-nums">{inCount ?? "–"}</span>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {answer("yes", "In")}
        {answer("no", "Can't")}
      </div>
      {status.kind === "done" && status.told && (
        <p role="status" className="mt-3 text-[15px] text-[#C9C4B8]">
          {status.told}
        </p>
      )}
      {status.kind === "error" && (
        <p role="alert" className="mt-3 text-[15px] font-semibold leading-snug text-red-400">
          {status.message}
        </p>
      )}
    </div>
  );
}

export default function RsvpButtons({
  token,
  dateLabel,
}: {
  token: string;
  dateLabel: string;
}) {
  const { status, submit } = useQuickRsvp(token);

  if (status.kind === "done") {
    const isIn = status.response === "yes";
    return (
      <div role="status" className="pt-5 text-center">
        <p className={`flex items-center justify-center gap-2 text-[26px] font-bold leading-tight ${isIn ? "text-[#7DFF62]" : ""}`}>
          {isIn && <Check size={26} strokeWidth={3} aria-hidden="true" />}
          {isIn ? "You're in!" : "Noted, see you next time"}
        </p>
        <p className="mb-5 mt-1.5 text-[17px] leading-snug text-[#C9C4B8]">
          {dateLabel}
          {status.inCount !== null ? `, ${status.inCount} in so far` : ""}
          {status.told && <span className="mt-1 block">{status.told}</span>}
        </p>
        <button type="button" onClick={() => submit(isIn ? "no" : "yes")} className={`${PLAIN} w-full`}>
          Changed your mind? Switch to {isIn ? "I'm out" : "I'm in"}
        </button>
      </div>
    );
  }

  const submitting = status.kind === "submitting" ? status.response : null;

  return (
    <div className="pt-5">
      <p className="mb-3 text-center text-[19px] font-bold">Are you in?</p>
      <div className="grid gap-2.5">
        <button type="button" disabled={status.kind === "submitting"} onClick={() => submit("yes")} className={`${GO} w-full`}>
          {submitting === "yes" ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : "I'm in"}
        </button>
        <button type="button" disabled={status.kind === "submitting"} onClick={() => submit("no")} className={`${PLAIN} w-full`}>
          {submitting === "no" ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : "I'm out"}
        </button>
      </div>

      {status.kind === "error" && (
        <p role="alert" className="mt-4 text-center text-[15px] font-semibold leading-snug text-red-400">
          {status.message}
        </p>
      )}
    </div>
  );
}
