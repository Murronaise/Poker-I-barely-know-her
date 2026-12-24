"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";

/** Comes up from the bottom. Only ever open after a tap, so there's always a page to put it on. */
export default function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const shut = useRef(close);
  useEffect(() => { shut.current = close; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return shut.current();
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input")];
      const at = all.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at === all.length - 1) {
        e.preventDefault();
        (e.shiftKey ? all.at(-1) : all[0])?.focus();
      }
    };
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = was;
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} data-still="group-sheet" onClick={close} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-[5px] md:items-center md:p-6">
      <motion.div
        ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={id} onClick={(e) => e.stopPropagation()}
        initial={{ y: 60 }} animate={{ y: 0 }} transition={{ type: "spring", damping: 30, stiffness: 340 }}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] border-t border-white/20 bg-[#10151d] px-[18px] pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-3 text-[#FAFAFA] shadow-[0_-20px_60px_#000] outline-none md:rounded-[28px] md:border"
      >
        <button type="button" onClick={close} aria-label="Close" className="mx-auto -mb-2 -mt-3 flex min-h-11 items-center px-8"><span className="block h-[5px] w-11 rounded-full bg-white/25" /></button>
        <h2 id={id} className="text-[1.6rem] font-black leading-tight tracking-tight [overflow-wrap:anywhere]">{title}</h2>
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
