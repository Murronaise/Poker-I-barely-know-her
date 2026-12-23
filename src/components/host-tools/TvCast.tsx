"use client";

// "TV" button + sheet for the host's Live Table header. The sheet hands out
// the no-login TV link (/games/<id>/tv?k=<signed key>, signed server-side by
// /api/tv/link, admin only) and says how to get it onto a big screen. The link
// carries its own key, so nothing has to log in.
//
// There's no Cast button: a phone's browser can only cast Google's own
// receiver apps, never an ordinary page.

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import Image from "next/image";
import { Check, Copy, ExternalLink, Loader2, MonitorPlay, X } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";

type LinkState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; url: string };

export default function TvCastButton({ gameId }: { gameId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Show the game on a TV"
        className="inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 font-bold text-xs uppercase tracking-widest transition-colors"
      >
        <MonitorPlay size={12} /> TV
      </button>
      <AnimatePresence>{open && <TvCastSheet gameId={gameId} onClose={() => setOpen(false)} />}</AnimatePresence>
    </>
  );
}

export function TvCastSheet({ gameId, onClose }: { gameId: string; onClose: () => void }) {
  const [link, setLink] = useState<LinkState>({ status: "loading" });
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  // Sign the link server-side.
  useEffect(() => {
    const ctl = new AbortController();
    void (async () => {
      try {
        const res = await fetch("/api/tv/link", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameId }),
          signal: ctl.signal,
        });
        const data = (await res.json().catch(() => null)) as { path?: string; error?: string } | null;
        if (!res.ok || !data?.path) {
          setLink({
            status: "error",
            message: res.status === 403 || res.status === 401 ? "Only the host can create a TV link." : (data?.error ?? "Couldn't create the TV link."),
          });
          return;
        }
        setLink({ status: "ready", url: `${window.location.origin}${data.path}` });
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setLink({ status: "error", message: "Couldn't reach the server. Check your connection." });
      }
    })();
    return () => ctl.abort();
  }, [gameId]);

  const url = link.status === "ready" ? link.url : null;

  // QR code of the signed link, generated in the browser. Failure just hides it.
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#0E1117", light: "#FFFFFF" } })
      .then((dataUrl) => {
        if (!cancelled) setQr(dataUrl);
      })
      .catch(() => {
        if (!cancelled) setQr(null);
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  // Escape closes; every other key is kept from the host board's global
  // shortcuts (Space / R / B change the blind clock) while the sheet is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Select the link and copy it by hand.");
    }
  };

  const btn =
    "inline-flex items-center justify-center gap-2 w-full min-h-11 px-4 rounded-xl border font-black tracking-widest uppercase text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed";
  const primary = `${btn} border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]`;

  // On <body>, so the live table's own layer doesn't leave the header on top.
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tv-sheet-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-end sm:items-center justify-center p-4 sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 24, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ duration: 0.25, ease: "easeOut" }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#0E1117] border border-white/10 rounded-3xl max-w-md w-full p-6 relative shadow-[0_0_50px_rgba(0,0,0,0.5)] max-h-full overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 text-white/60 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
          aria-label="Close"
        >
          <X size={22} />
        </button>
        <h2 id="tv-sheet-title" className="flex items-center gap-2 text-xl font-black tracking-widest uppercase">
          <MonitorPlay size={20} className="text-[#39FF14]" /> Show on TV
        </h2>
        <p className="text-sm text-white/60 mt-1 mb-5">
          A big blind clock, pot and event feed. The TV needs no login: the link carries its own key, so only share it with people at the table.
        </p>

        {link.status === "loading" && (
          <div className="flex items-center justify-center gap-2 py-8 text-white/60 text-sm font-bold tracking-widest uppercase">
            <Loader2 size={16} className="animate-spin" /> Making your link…
          </div>
        )}
        {link.status === "error" && (
          <p role="alert" className="py-6 text-center text-red-300 text-sm font-bold">
            {link.message}
          </p>
        )}
        {link.status === "ready" && (
          <div className="flex flex-col gap-3">
            <button type="button" className={primary} onClick={() => window.open(link.url, "_blank", "noopener")}>
              <ExternalLink size={16} /> Open on this screen
            </button>

            <div>
              <p className="text-xs font-black tracking-widest uppercase text-white/55 mb-1.5">TV link</p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={link.url}
                  aria-label="TV link"
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-xs font-mono text-white/70 focus:outline-none focus:ring-1 focus:ring-[#39FF14]/50"
                />
                <button
                  type="button"
                  onClick={copy}
                  className="inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white/80 font-black tracking-widest uppercase text-xs transition-colors"
                >
                  {copied ? <Check size={14} className="text-[#39FF14]" /> : <Copy size={14} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            {qr && (
              <div className="flex flex-col items-center gap-2">
                <div className="bg-white rounded-2xl p-3">
                  <Image src={qr} alt="QR code for the TV link" width={240} height={240} unoptimized className="block w-44 h-44" />
                </div>
                <p className="text-sm text-white/65">Scan with another phone or tablet</p>
              </div>
            )}
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-white/10 text-sm text-white/65 space-y-2">
          <p className="text-xs font-black tracking-widest uppercase text-white/55">Getting it on the TV</p>
          <p>
            <span className="text-white/85 font-bold">Laptop and a cable:</span> the sure way. Open this page on the laptop and tap Open on this screen.
          </p>
          <p>
            <span className="text-white/85 font-bold">iPhone or iPad:</span> open the link, then Control Centre, Screen Mirroring. Your TV needs AirPlay.
          </p>
          <p>
            <span className="text-white/85 font-bold">Android:</span> open the link, then Cast or Smart View in your quick settings.
          </p>
          <p>
            <span className="text-white/85 font-bold">The TV&apos;s own browser:</span> type in the link. TVs from before 2024 may show a blank page.
          </p>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}
