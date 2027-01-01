"use client";

// The top of every page, for somebody in two groups or more: which one this is,
// and a tap to go to another. With one group it's the app's own name, as ever.

import { useState, type ReactNode } from "react";
import { useWholePath } from "@/lib/groups/nav";
import { ChevronDown } from "@/components/icons";
import { useGroupOf } from "@/lib/groups/last";
import { EmblemPicture, inColour, QUIET } from "./GroupCard";
import GroupCards from "./GroupCards";
import styles from "./groups.module.css";
import LeaveSheet from "./LeaveSheet";
import Sheet from "./Sheet";
import { useMyGroups } from "./use-my-groups";

export default function GroupSwitcher({ userId, children }: { userId: string | null; children: ReactNode }) {
  const code = useGroupOf(useWholePath());
  const groups = useMyGroups(userId);
  const [open, setOpen] = useState<"list" | "leave" | null>(null);
  if (!groups || groups.length < 2) return children;
  const here = groups.find((g) => g.code === code);
  const waiting = groups.some((g) => g !== here && (g.voteWaiting || g.askedToHost));
  const name = here?.name ?? "Your groups";
  return (
    <>
      <button
        type="button" onClick={() => setOpen("list")} aria-haspopup="dialog" aria-label={`${name}. Your groups${waiting ? ", something's waiting in another" : ""}`}
        style={inColour(here?.colour ?? "grey")}
        className={`${styles.pill} relative flex h-[46px] min-w-0 items-center gap-2 rounded-[15px] py-1 pl-2 pr-3 text-[17px] font-extrabold text-white transition-shadow hover:shadow-[0_0_18px_rgba(255,255,255,0.18)]`}
      >
        <EmblemPicture emblem={here?.emblem ?? "spade"} size={32} />
        <span className="min-w-0 truncate md:max-lg:max-w-28 lg:max-w-56">{name}</span>
        <ChevronDown size={18} strokeWidth={3} aria-hidden="true" className="shrink-0 text-white/75" />
        {waiting && <span aria-hidden="true" className="absolute -right-1 -top-1 size-3 rounded-full border-2 border-[#070909] bg-[#E8C98F]" />}
      </button>
      {open === "list" && (
        <Sheet title="Your groups" close={() => setOpen(null)}>
          <GroupCards groups={groups} here={here} />
          {here && <button type="button" onClick={() => setOpen("leave")} className={`${QUIET} -mb-2 mt-2 [overflow-wrap:anywhere]`}>Leave {here.name}</button>}
        </Sheet>
      )}
      {open === "leave" && here && userId && <LeaveSheet group={here} userId={userId} close={() => setOpen(null)} />}
    </>
  );
}
