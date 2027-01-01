"use client";

// Eight boxes, but really one: so pasting, deleting and the phone's own
// keyboard all work the way they do anywhere else.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { toast } from "sonner";
import { tidyCode } from "@/lib/groups/joining";
import { GO, LEAD, PLAIN, QUIET, TITLE } from "./GroupCard";
import Stage from "./Stage";

type Reader = { detect: (from: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type WithReader = Window & { BarcodeDetector?: new (o: { formats: string[] }) => Reader };

export default function TypeCode() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [focused, setFocused] = useState(false);
  const [wrong, setWrong] = useState("");
  const [scanning, setScanning] = useState(false);
  const [canScan, setCanScan] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setCanScan("BarcodeDetector" in window && !!navigator.mediaDevices?.getUserMedia), 0);
    return () => clearTimeout(id);
  }, []);

  const open = useCallback((code: string) => router.push(`/join/${code}`), [router]);
  const change = (value: string) => {
    setWrong("");
    // A whole link or message pasted in.
    const whole = tidyCode(value);
    const next = whole ?? value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    setTyped(next);
    if (whole) open(whole);
    else if (next.length === 8) setWrong("That's not one of our codes. They never have a 0, 1, I, L, O or U in them.");
  };
  const paste = async () => {
    try {
      const code = tidyCode(await navigator.clipboard.readText());
      if (code) return open(code);
      toast.error("There's no link in what you copied. Copy the whole message and try again.");
    } catch {
      toast.error("Press and hold on the boxes, then tap Paste.");
    }
  };
  const boxes = Array.from({ length: 8 }, (_, i) => (
    <span key={i} className={`grid min-h-[58px] place-items-center rounded-[14px] border bg-black/35 text-[23px] font-extrabold transition-[border-color,box-shadow] ${focused && i === Math.min(typed.length, 7) ? "border-cyan-400 shadow-[0_0_0_3px_rgba(232,201,143,0.17)]" : "border-white/20"}`}>
      {typed[i] ?? ""}
    </span>
  ));

  return (
    <Stage at="code" back={() => router.back()}>
      <h1 className={`${TITLE} mt-4`}>Join a group</h1>
      <p className={`${LEAD} mt-1`}>The host has a code for you.</p>
      <div className="relative mt-6">
        <div aria-hidden="true" className="grid grid-cols-[repeat(4,1fr)_8px_repeat(4,1fr)] gap-1.5">
          {boxes.slice(0, 4)}<span />{boxes.slice(4)}
        </div>
        <input
          value={typed} onChange={(e) => change(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          aria-label="The group's code, 8 letters and numbers" aria-invalid={!!wrong || undefined} autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
          className="absolute inset-0 h-full w-full cursor-text rounded-[14px] bg-transparent text-base text-transparent caret-transparent outline-none"
        />
      </div>
      {wrong && <p role="alert" className="mt-3 text-[15px] font-bold leading-snug text-red-300">{wrong}</p>}
      <div className="mt-5 grid gap-1.5 pb-8">
        {canScan ? <button type="button" onClick={() => setScanning(true)} className={PLAIN}>Scan it instead</button>
          : <p className={`${LEAD} rounded-[17px] border border-white/10 bg-white/5 p-4`}>Got a square code to scan? Point your phone&apos;s camera at it, then tap the link that comes up.</p>}
        <button type="button" onClick={() => void paste()} className={QUIET}>Paste a link</button>
      </div>
      {scanning && <Scanner found={open} close={() => setScanning(false)} />}
    </Stage>
  );
}

function Scanner({ found, close }: { found: (code: string) => void; close: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let over = false;
    let stream: MediaStream | null = null;
    const look = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (over) return stream.getTracks().forEach((t) => t.stop());
        const el = video.current!;
        el.srcObject = stream;
        await el.play();
        const reader = new (window as WithReader).BarcodeDetector!({ formats: ["qr_code"] });
        while (!over) {
          const seen = await reader.detect(el).catch(() => []);
          // Only a link of ours: any 8 letters on a poster isn't one.
          const code = seen.map((s) => (/\/join\//.test(s.rawValue) ? tidyCode(s.rawValue) : null)).find(Boolean);
          if (code && !over) return found(code);
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        if (!over) setProblem("The camera didn't open. Type the code instead.");
      }
    };
    void look();
    return () => {
      over = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [found]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Scan the code" className="fixed inset-0 z-[80] flex flex-col bg-black">
      <video ref={video} muted playsInline className="min-h-0 w-full flex-1 object-cover" />
      <div className="safe-pb grid gap-3 bg-[#070909] p-[18px] text-center">
        <p role="status" className="text-base font-bold">{problem || "Point it at the square code"}</p>
        <button type="button" autoFocus onClick={close} className={GO}>Type it instead</button>
      </div>
    </div>
  );
}
