"use client";

// A board's trophy on its own, as big as the screen allows. Here a finger turns it.

import { useEffect, useRef } from "react";
import { X } from "@/components/icons";
import TrophyStage from "@/components/vault/TrophyStage";

export default function TrophyFull({ src, title, line, onClose }: { src: string; title: string; line: string; onClose: () => void }) {
  // The browser's own pop-up: it keeps the keyboard inside, and Escape or the phone's Back closes it.
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    box.current!.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog ref={box} aria-labelledby="trophy-full" onClose={onClose} className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 bg-[#070909] p-0 text-center text-white outline-none">
      <div className="mx-auto flex min-h-full max-w-[520px] flex-col justify-center pb-5 pt-10 [@media(max-height:480px)]:pb-2 [@media(max-height:480px)]:pt-2">
        <TrophyStage src={src} full />
        <div className="px-6">
          <h2 id="trophy-full" className="mt-5 text-[30px] [@media(max-height:480px)]:mt-2 font-bold leading-tight text-balance">
            {title}
          </h2>
          <p className="mt-2 text-[17px] leading-snug text-[#C9C4B8] text-pretty">{line}</p>
          <p className="mt-4 text-[14.5px] [@media(max-height:480px)]:mt-2 font-semibold text-[#E8C98F]">Drag it to turn it round</p>
        </div>
      </div>
      <button type="button" onClick={() => box.current!.close()} aria-label="Close" className="fixed right-3 top-[calc(0.75rem+env(safe-area-inset-top))] grid size-12 place-items-center rounded-full bg-black/60 text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.2)] hover:bg-black">
        <X size={24} aria-hidden="true" />
      </button>
    </dialog>
  );
}
