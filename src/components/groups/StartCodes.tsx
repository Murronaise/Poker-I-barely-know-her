"use client";

import { useState } from "react";
import { Copy, MessageCircle } from "@/components/icons";
import { toast } from "sonner";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { showCode } from "@/lib/groups/joining";
import type { StartCode } from "@/lib/groups/joining-db";
import { askApp } from "./ask";
import { BOX, PANEL, SMALL } from "./GroupCard";

export default function StartCodes({ codes: first, site }: { codes: StartCode[]; site: string }) {
  const [codes, setCodes] = useState(first);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const words = (c: StartCode) => `Here's your code to start your own poker group: ${showCode(c.code)}. Tap this to begin: ${site}/start?code=${c.code}`;
  const make = async () => {
    setBusy(true);
    const said = await askApp<{ made: StartCode }>("starters", { note });
    setBusy(false);
    if (!said.ok) return void toast.error(said.error);
    setCodes((c) => [said.made, ...c]);
    setNote("");
  };
  const copy = async (c: StartCode) => {
    try {
      await navigator.clipboard.writeText(words(c));
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy it. Use WhatsApp instead.");
    }
  };
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void make(); }} className={`${PANEL} mt-4`}>
        <label htmlFor="code-for" className="block text-base font-extrabold">Who&apos;s it for?</label>
        <div className="mt-2.5 flex gap-2.5">
          <input id="code-for" value={note} maxLength={60} onChange={(e) => setNote(e.target.value)} placeholder="So you can tell them apart" autoComplete="off" className={`${BOX} min-w-0 flex-1`} />
          <button type="submit" disabled={busy} className={`${SMALL} min-h-[50px] !border-transparent !bg-[#7DFF62] !text-[#04140a]`}>Make one</button>
        </div>
      </form>
      <ul className="mt-3.5 grid gap-3">
        {codes.map((c) => (
          <li key={c.code} className={`${PANEL} flex items-center gap-2.5 ${c.used_at ? "opacity-70" : ""}`}>
            <p className="min-w-0 flex-1 leading-tight">
              <span className={`block text-lg font-extrabold tracking-[0.06em] ${c.used_at ? "line-through" : ""}`}>{showCode(c.code)}</span>
              <span className="text-[15px] text-white/65 [overflow-wrap:anywhere]">{c.note ? `${c.note} · ` : ""}{c.used_at ? "Used" : "Not used yet"}</span>
            </p>
            {!c.used_at && (
              <>
                <button type="button" onClick={() => void copy(c)} aria-label={`Copy ${showCode(c.code)}`} className={`${SMALL} w-11 !px-0`}><Copy size={18} aria-hidden="true" /></button>
                <a href={whatsappShareUrl(words(c))} target="_blank" rel="noopener noreferrer" aria-label={`Send ${showCode(c.code)} on WhatsApp`} className={`${SMALL} w-11 !px-0`}><MessageCircle size={18} aria-hidden="true" /></a>
              </>
            )}
          </li>
        ))}
      </ul>
      {codes.length === 0 && <p className="mt-6 text-center text-base text-white/70">No codes yet. Make one and send it to whoever&apos;s starting a group.</p>}
    </>
  );
}
