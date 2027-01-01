import type { ReactNode } from "react";
import { GO, PLAIN } from "@/components/vault/kit";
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
      <div className="over-picture mx-auto max-w-md pt-[min(74vw,350px)]">
        <p className="mb-1 text-[15px] font-semibold text-[#E8C98F]">{eyebrow}</p>
        <h1 className="text-[clamp(26px,8.2vw,32px)] font-bold leading-tight text-balance">{title}</h1>
        <div className="mb-6 mt-3 text-[17px] leading-snug text-[#C9C4B8]">{children}</div>
        <div className="flex flex-col gap-2.5 [text-shadow:none]">{actions}</div>
      </div>
    </div>
  );
}

/** The one thing to do, and the way out underneath it. */
export const sceneMainAction = `${GO} w-full`;
export const sceneOtherAction = `${PLAIN} w-full`;
