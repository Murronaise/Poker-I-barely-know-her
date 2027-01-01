"use client";

// The vault door on the pages for getting in (login, signup, forgot-password,
// reset-password). Purely presentational: no auth logic lives here, every page
// keeps its own state, handlers and render gates.

import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { ChevronLeft } from "@/components/icons";
import { FIELD, GO } from "@/components/vault/kit";
import css from "./door.module.css";

export const doorStyles = css;

const ROOM = "relative flex-1 overflow-x-hidden bg-[#070909] pb-10 text-white md:min-h-0 md:overflow-y-auto";
/** Logging in covers the whole screen, bars and all. */
const WHOLE = "fixed inset-0 z-[70] overflow-y-auto overflow-x-hidden overscroll-contain bg-[#070909] pb-6 text-white";

/** The page around a door. */
export function DoorRoom({ backHref, backLabel, whole = false, children }: { backHref?: string; backLabel?: string; whole?: boolean; children: ReactNode }) {
  return (
    <main className={whole ? WHOLE : ROOM}>
      <div className={`${css.room} ${whole ? css.tall : ""}`}>
        <div className={css.door}>
          {backHref && <Link href={backHref} className="absolute left-3 top-[calc(0.5rem+env(safe-area-inset-top,0px))] z-10 inline-flex min-h-11 items-center gap-1 rounded-full bg-[#070909]/80 pl-2 pr-4 text-[15px] font-semibold text-white hover:text-[#7DFF62]">
            <ChevronLeft size={18} aria-hidden="true" /> {backLabel}
          </Link>}
          {children}
        </div>
      </div>
    </main>
  );
}

/** Making an account, or a new password: the top of the door, then the form. */
export function ClubDoor({ backHref, backLabel, plaque, title, subtitle, shut = false, children, footer }: {
  /** Left out on a link from outside, where there's nowhere to go back to. */
  backHref?: string;
  backLabel?: string;
  /** The small brass line above the title. */
  plaque: string;
  title: string;
  subtitle: string;
  /** Nobody's getting in this way, so its lights are off. */
  shut?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <DoorRoom backHref={backHref} backLabel={backLabel}>
      <div className={css.top} data-shut={shut || undefined} aria-hidden="true" />
      <div className="relative px-7">
        <div className="-mt-5 mb-6 text-center">
          <p className="text-[15px] font-semibold text-[#E8C98F] [text-shadow:0_1px_6px_#000]">{plaque}</p>
          <h1 className="mt-1 text-[26px] font-bold leading-tight">{title}</h1>
          <p className="mt-1 text-[17px] leading-snug text-[#C9C4B8]">{subtitle}</p>
        </div>
        {children}
        {footer && <div className="mt-6">{footer}</div>}
      </div>
    </DoorRoom>
  );
}

/** While a page checks whether the visitor is signed in. */
export function DoorLoading({ whole = false }: { whole?: boolean }) {
  if (whole) {
    return (
      <main className={WHOLE}>
        <div className={`${css.room} ${css.tall}`}>
          <div className={css.whole} data-shut />
          <p className="sr-only" role="status">Loading…</p>
        </div>
      </main>
    );
  }
  return (
    <main className="relative flex-1 overflow-hidden bg-[#070909] text-white">
      <div className={css.room}>
        <div className={css.door}>
          <div className={css.top} data-shut aria-hidden="true" />
          <p className="text-center text-[17px] text-[#C9C4B8]" role="status">Loading…</p>
        </div>
      </div>
    </main>
  );
}

export const doorLabelClass = "mb-1.5 block text-[15px] font-semibold text-[#C9C4B8]";
export const doorInputClass = FIELD;
export const doorPrimaryClass = `${GO} w-full`;
export const doorRevealButtonClass = "absolute right-0 top-0 grid h-full w-12 place-items-center";
/** What went wrong, under the boxes. */
export const doorErrorClass = "text-[15px] font-semibold leading-snug text-red-400";

/** Under the form: the other way in. */
export function DoorFooterLink({ prompt, href, cta }: { prompt: string; href: string; cta: string }) {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-2 text-[15px] text-[#C9C4B8]">
      {prompt}
      <Link href={href} className="inline-flex min-h-11 items-center font-bold text-[#7DFF62] hover:text-white">{cta}</Link>
    </p>
  );
}
