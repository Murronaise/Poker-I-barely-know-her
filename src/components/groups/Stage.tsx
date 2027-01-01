"use client";

// The whole screen for starting and joining: nothing else to tap, and the
// button's always at the bottom, or after the last question if that's lower.

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft } from "@/components/icons";
import styles from "./groups.module.css";
import { inColour } from "./GroupCard";
import type { Colour } from "@/lib/groups/look";

export default function Stage({ colour, glow, back, step, wide, foot, children, at }: {
  colour?: Colour;
  /** Light the room in the group's colour. */
  glow?: boolean;
  back?: () => void;
  /** Which of the three, for the bars at the top. */
  step?: 1 | 2 | 3;
  /** A picture that goes right to the edges, above everything. */
  wide?: ReactNode;
  foot?: ReactNode;
  children?: ReactNode;
  /** Changes with each screen, so a new one starts at the top. */
  at: string;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    box.current?.scrollTo(0, 0);
    box.current?.focus({ preventScroll: true });
  }, [at]);
  const style: CSSProperties | undefined = colour && inColour(colour);
  return (
    <main ref={box} tabIndex={-1} style={style} className="fixed inset-0 z-[70] overflow-y-auto overscroll-contain bg-[#070909] text-[#FBF2E0] outline-none safe-px" data-stage>
      <div className={`mx-auto flex min-h-full max-w-md flex-col ${glow ? `${styles.glow} sm:max-w-none sm:items-center` : "bg-[radial-gradient(circle_at_50%_0,rgba(232,201,143,0.09),transparent_400px)]"}`}>
        {wide}
        <div className={`flex w-full max-w-md flex-1 flex-col px-[18px] ${wide ? "" : "safe-pt"}`}>
          {(back || step) && (
            <div className="mt-3 flex h-11 items-center gap-2">
              {back && (
                <button type="button" onClick={back} aria-label="Back" className="-ml-3 grid size-11 shrink-0 place-items-center text-[#C9C4B8] hover:text-white">
                  <ChevronLeft size={28} aria-hidden="true" />
                </button>
              )}
              {step && (
                <div role="img" aria-label={`Step ${step} of 3`} className="flex flex-1 gap-1.5">
                  {[1, 2, 3].map((n) => <span key={n} className={`h-[5px] flex-1 rounded-full transition-colors ${n <= step ? "bg-[#7DFF62] shadow-[0_0_10px_rgba(57,255,20,0.5)]" : "bg-white/15"}`} />)}
                </div>
              )}
            </div>
          )}
          <div key={at} className="rise-in flex-1">{children}</div>
          {foot && <div className="mt-6 grid gap-2.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">{foot}</div>}
        </div>
      </div>
    </main>
  );
}

/** The two doors standing open, in a group's colour. */
export function WidePicture({ src, width, height, fade, children, className = "" }: { src: string; width: number; height: number; fade?: boolean; children?: ReactNode; className?: string }) {
  return (
    <div className={`relative w-full max-w-md self-center ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      <img src={src} alt="" width={width} height={height} fetchPriority="high" className={`block h-auto w-full ${fade ? styles.doors : ""}`} />
      {children}
    </div>
  );
}
