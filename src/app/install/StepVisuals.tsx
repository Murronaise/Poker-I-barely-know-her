// Small drawings of the iPhone controls each install step talks about, so
// people can match the step to what's on their screen. They're simplified
// look-alikes of iOS 26/27 Safari (not screenshots), with the thing to tap
// ringed in neon. Decorative only: the step text says the same thing, so
// every visual is aria-hidden.

import type { ReactNode } from "react";
import Image from "next/image";
import {
  ChevronDown,
  Compass,
  Lock,
  Menu,
  MoreHorizontal,
  Plus,
  Share,
  SquarePlus,
} from "lucide-react";

/** Neon ring around the control to tap. */
function Tap({ children, round = false }: { children: ReactNode; round?: boolean }) {
  return (
    <span
      className={`relative inline-flex items-center justify-center ring-2 ring-[#39FF14] ring-offset-2 ring-offset-[#1c1f26] shadow-[0_0_14px_rgba(57,255,20,0.55)] ${
        round ? "rounded-full" : "rounded-lg"
      }`}
    >
      {children}
    </span>
  );
}

/** The phone-ish panel every visual sits in. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="mt-2.5 rounded-xl border border-white/10 bg-[#1c1f26] px-3 py-2.5 max-w-[280px] select-none"
    >
      {children}
    </div>
  );
}

export function SafariAppVisual() {
  return (
    <Frame>
      <div className="flex items-center gap-2.5">
        <Tap>
          <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-gradient-to-b from-sky-400 to-blue-600">
            <Compass size={22} className="text-white" />
          </span>
        </Tap>
        <span className="text-[11px] font-semibold text-white/70">Safari</span>
      </div>
    </Frame>
  );
}

/** iOS 27: ☰ beside the address bar, then Share in the menu. */
export function MenuShareVisual() {
  return (
    <Frame>
      <div className="flex items-center gap-2">
        <Tap>
          <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-white/10 text-white">
            <Menu size={15} />
          </span>
        </Tap>
        <span className="flex-1 min-w-0 flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 text-[10px] text-white/60 truncate">
          <Lock size={9} className="shrink-0" />
          <span className="truncate">poker-i-barely-know-her…</span>
        </span>
      </div>
      <div className="mt-2.5 flex items-center gap-2 pl-1">
        <span className="text-[10px] text-white/35">then</span>
        <Tap>
          <span className="flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white">
            <Share size={12} />
            Share
          </span>
        </Tap>
      </div>
      <p className="mt-2 text-[9px] text-white/35 leading-snug">
        iOS 26 shows <MoreHorizontal size={10} className="inline -mt-px" /> instead of ☰
      </p>
    </Frame>
  );
}

/** The share sheet's row of round actions, ending in View More. */
export function ViewMoreVisual() {
  return (
    <Frame>
      <div className="flex items-end gap-2.5">
        {["Copy", "Bookmark", "Find"].map((label) => (
          <span key={label} className="flex flex-col items-center gap-1">
            <span className="w-8 h-8 rounded-full bg-white/10" />
            <span className="text-[8px] text-white/35">{label}</span>
          </span>
        ))}
        <span className="flex flex-col items-center gap-1">
          <Tap round>
            <span className="flex items-center justify-center w-8 h-8 rounded-full bg-white/15 text-white">
              <ChevronDown size={16} />
            </span>
          </Tap>
          <span className="text-[8px] font-semibold text-[#39FF14]">View More</span>
        </span>
      </div>
    </Frame>
  );
}

/** The Add to Home Screen row, then the Add sheet. */
export function AddToHomeVisual() {
  return (
    <Frame>
      <Tap>
        <span className="flex w-[220px] items-center justify-between rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white">
          Add to Home Screen
          <SquarePlus size={14} />
        </span>
      </Tap>
      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5">
        <span className="text-[10px] text-white/70">Open as Web App</span>
        {/* Toggle, switched on */}
        <span className="relative inline-block w-7 h-4 rounded-full bg-[#34C759]">
          <span className="absolute right-0.5 top-0.5 w-3 h-3 rounded-full bg-white" />
        </span>
      </div>
      <div className="mt-2 flex justify-end">
        <Tap>
          <span className="rounded-lg bg-[#0A84FF] px-3 py-1 text-[11px] font-bold text-white">
            Add
          </span>
        </Tap>
      </div>
    </Frame>
  );
}

/** The finished home-screen icon. */
export function HomeIconVisual() {
  return (
    <Frame>
      <div className="flex items-center gap-3">
        <span className="flex flex-col items-center gap-1">
          <Tap>
            <Image
              src="/icons/icon-192.png"
              alt=""
              width={36}
              height={36}
              className="rounded-lg"
            />
          </Tap>
          <span className="text-[8px] text-white/60">Poker</span>
        </span>
        <span className="text-[10px] text-white/40 leading-snug">
          Opens full-screen, no address bar
        </span>
      </div>
    </Frame>
  );
}

/** Chrome on iPhone: Share sits at the right of the address bar. */
export function ChromeShareVisual() {
  return (
    <Frame>
      <div className="flex items-center gap-2">
        <span className="flex-1 min-w-0 flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1.5 text-[10px] text-white/60 truncate">
          <Lock size={9} className="shrink-0" />
          <span className="truncate">poker-i-barely-know-her…</span>
        </span>
        <Tap>
          <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-white/10 text-white">
            <Share size={14} />
          </span>
        </Tap>
      </div>
      <p className="mt-2 text-[9px] text-white/35 leading-snug">
        Edge and Firefox: open the menu (••• or ☰), then Share
      </p>
    </Frame>
  );
}

/** Edit Actions → + next to Add to Home Screen (adds it to Favourites). */
export function PinActionVisual() {
  return (
    <Frame>
      <div className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5">
        <span className="text-[10px] text-white/70">Edit Actions…</span>
      </div>
      <div className="mt-2 flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5">
        <Tap round>
          <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#34C759] text-white">
            <Plus size={11} strokeWidth={3} />
          </span>
        </Tap>
        <span className="text-[11px] font-semibold text-white">Add to Home Screen</span>
      </div>
    </Frame>
  );
}
