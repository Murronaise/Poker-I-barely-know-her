import type { ReactNode } from "react";
import Picture from "@/components/Picture";
import type { PictureName } from "@/lib/pictures";

/**
 * A whole screen with nothing else to show: offline, page not found, or a page
 * that didn't load. The picture fills the top and the words sit on its dark
 * end. No hooks and no motion, so it still works before (or without) scripts.
 */
export default function SceneScreen({
  picture,
  eyebrow,
  title,
  children,
  actions,
}: {
  picture: PictureName;
  /** Says plainly what happened; the title can have some fun. */
  eyebrow: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="relative isolate flex-1 min-h-0 overflow-auto px-6 pb-10 text-center">
      <Picture name={picture} eager className="pointer-events-none absolute left-1/2 top-0 -z-10 w-full max-w-lg -translate-x-1/2" />
      <div className="over-picture mx-auto max-w-md pt-[min(68vw,340px)]">
        <p className="mb-2 text-xs font-black uppercase tracking-[0.14em] text-[#39FF14]">{eyebrow}</p>
        <h1 className="text-[2.35rem] font-black leading-[1.03] tracking-tight text-balance md:text-5xl">{title}</h1>
        <div className="mb-6 mt-3 text-base text-white/75">{children}</div>
        <div className="flex flex-col gap-1 [text-shadow:none]">{actions}</div>
      </div>
    </div>
  );
}

/** The one thing to do, and the way out underneath it. */
export const sceneMainAction =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#39FF14] px-6 text-base font-black uppercase tracking-wider text-black transition-shadow hover:shadow-[0_0_26px_rgba(57,255,20,0.5)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white";
export const sceneOtherAction =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-6 text-base font-black uppercase tracking-wider text-white/75 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60";
