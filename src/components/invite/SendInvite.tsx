"use client";

// Sending someone their link: asks the server for one, opens WhatsApp with the
// message written, and leaves buttons behind in case WhatsApp didn't open.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { Brass, Check, Copy, MessageCircle, X } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";
import { toast } from "sonner";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { plainError } from "@/lib/plain-error";

export type SentInvite = { playerName: string; url: string; message: string; expiresAt: string };

/** WhatsApp, with the message written; the host picks who it goes to. */
function openWhatsApp(message: string) {
  const url = whatsappShareUrl(message);
  // Phones block a new tab that opens after a wait. Going there in this one
  // hands over to WhatsApp and leaves the app as it was.
  if (window.matchMedia("(pointer: coarse)").matches) window.location.href = url;
  else window.open(url, "_blank", "noopener");
}

export function useSendInvite() {
  /** Whose link is being made. */
  const [busy, setBusy] = useState<string | null>(null);
  const [sent, setSent] = useState<SentInvite | null>(null);
  const send = async (playerName: string): Promise<SentInvite | null> => {
    if (busy !== null) return null;
    setBusy(playerName);
    try {
      const res = await askSite("/api/admin/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ playerName }),
      });
      const json = (await res.json().catch(() => null)) as (SentInvite & { ok?: boolean; error?: string }) | null;
      if (!res.ok || !json?.ok) {
        toast.error(plainError(json?.error, "Couldn't make the link. Try again in a minute."));
        return null;
      }
      setSent(json);
      openWhatsApp(json.message);
      return json;
    } catch {
      toast.error("Couldn't make the link. Check your signal, then try again.");
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, sent, send, clear: () => setSent(null) };
}

const until = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/London" });

/** Left on screen after sending, in case WhatsApp didn't open or they'd rather use something else. */
export function SentPanel({ sent, onClose, className = "" }: { sent: SentInvite; onClose: () => void; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sent.url);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy the link. Use WhatsApp instead.");
    }
  };
  const button = "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-black whitespace-nowrap transition-colors";
  return (
    <div role="status" className={`rise-in rounded-2xl border border-[#7DFF62]/40 bg-[#7DFF62]/[0.07] p-4 ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base font-black">{sent.playerName}&apos;s link is ready</p>
          <p className="mt-0.5 text-sm text-white/65">It works once, up to {until(sent.expiresAt)}. Any older one has stopped working.</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center text-white/60 hover:text-white">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={whatsappShareUrl(sent.message)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${button} bg-[#7DFF62] text-black hover:bg-[#5BFF3D]`}
        >
          <MessageCircle size={16} aria-hidden="true" /> Open WhatsApp
        </a>
        <button type="button" onClick={copy} className={`${button} border border-white/15 bg-white/5 text-white hover:bg-white/10`}>
          {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
    </div>
  );
}

/** The host's button on someone's own page. */
/** A row that makes somebody a link of their own, on their page. */
export function InviteButton({ playerName, hasAccount }: { playerName: string; hasAccount: boolean }) {
  const { busy, sent, send, clear } = useSendInvite();
  return (
    <>
      <button type="button" onClick={() => void send(playerName)} disabled={busy !== null} className={ROW}>
        <Brass name="mail" size={27} />
        <RowWords title={busy ? "Making it…" : hasAccount ? "Send new link" : "Send invite"} detail={hasAccount ? "So they can get back into their account" : "So they can join and see their own page"} />
      </button>
      {sent && <SentPanel sent={sent} onClose={clear} className="mt-3" />}
    </>
  );
}
