"use client";

// Every board at once, each with its object and whoever's top of it.

import { useEffect, useRef } from "react";
import { X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { boardPicture } from "@/components/vault/boards";
import { SHEET, VEIL } from "@/components/vault/kit";
import type { LeaderboardCategory } from "@/lib/leaderboard-data";

export default function AllBoards({
  boards,
  at,
  avatarMap,
  onPick,
  onClose,
}: {
  boards: LeaderboardCategory[];
  /** The one that's showing. */
  at: number;
  avatarMap: Record<string, string | null | undefined>;
  onPick: (i: number) => void;
  onClose: () => void;
}) {
  // The browser's own pop-up: it keeps the keyboard inside, and Escape closes it.
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current!;
    dialog.showModal();
    dialog.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog ref={box} aria-labelledby="all-boards" onClose={onClose} className={`${VEIL} m-0 border-0 p-0 outline-none h-dvh max-h-none w-screen max-w-none`} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`${SHEET} max-h-[88dvh]`}>
        <div className="sticky -top-5 z-10 -mx-5 -mt-5 flex items-center justify-between bg-[#15171A] py-2 pl-5 pr-2">
          <h2 id="all-boards" className="text-[22px] font-bold leading-tight">
            All {boards.length} boards
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center text-[#C9C4B8] hover:text-white">
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <ul>
          {boards.map((b, i) => {
            const top = b.rows.filter((r) => r.rank === 1);
            return (
              <li key={b.slug}>
                <button type="button" onClick={() => onPick(i)} aria-current={i === at || undefined} className="flex w-full items-center gap-3.5 border-b border-white/[0.08] py-2.5 text-left transition-colors hover:bg-white/[0.03]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed file */}
                  <img src={boardPicture(b.slug)} alt="" width={72} height={72} loading="lazy" className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[17px] font-bold leading-tight ${i === at ? "text-[#7DFF62]" : ""}`}>
                      {b.title}
                      {i === at && ", showing now"}
                    </span>
                    <span className="mt-0.5 block text-[14.5px] leading-snug text-[#C9C4B8]">{b.subtitle}</span>
                    {top.length > 0 && (
                      <span className="mt-1.5 flex items-center gap-2 text-[15px] font-semibold">
                        <span className="flex shrink-0">
                          {top.slice(0, 3).map((r, n) => (
                            <PlayerAvatar key={r.player} name={r.player} avatarUrl={avatarMap[r.player]} size={26} className={`rounded-full ${n ? "-ml-2.5" : ""}`} festiveHat="none" />
                          ))}
                        </span>
                        <span className="min-w-0 truncate">{top.length > 1 ? `${top.length} level on` : top[0].player}</span>
                        <span className="shrink-0 font-bold">{top[0].value}</span>
                      </span>
                    )}
                    {top.length === 0 && <span className="mt-1.5 block text-[15px] font-semibold">Nobody yet</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </dialog>
  );
}
