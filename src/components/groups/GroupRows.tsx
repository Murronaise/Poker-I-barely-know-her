"use client";

// On Me: which groups you're in, leaving this one, and what to do if its host has disappeared.

import { useState } from "react";
import { ChevronRight, Users } from "@/components/icons";
import Link, { useWholePath } from "@/lib/groups/nav";
import { codeIn } from "@/lib/groups/address";
import LeaveSheet from "./LeaveSheet";
import TakeOver from "./TakeOver";
import { useMyGroups } from "./use-my-groups";

const ROW = "group mb-4 flex min-h-14 w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left transition-colors hover:border-cyan-400/50";

export default function GroupRows({ userId }: { userId: string }) {
  const groups = useMyGroups(userId);
  const code = codeIn(useWholePath());
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const here = groups?.find((g) => g.code === code);
  return (
    <>
      <Link href="/groups" className={ROW}>
        <Users size={18} className="shrink-0 text-cyan-300" aria-hidden="true" />
        <span className="min-w-0 flex-1"><span className="block font-bold">Your groups</span><span className="block text-sm text-white/65">Join another, or start your own</span></span>
        <ChevronRight size={18} className="shrink-0 text-white/55 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
      {here?.canClaim && (
        <button type="button" onClick={() => setAsking(true)} className={ROW}>
          <span className="min-w-0 flex-1"><span className="block font-bold text-white/80 [overflow-wrap:anywhere]">Can&apos;t get hold of {here.host}?</span><span className="block text-sm text-white/65">Ask to take over as the host</span></span>
          <ChevronRight size={18} className="shrink-0 text-white/55" aria-hidden="true" />
        </button>
      )}
      {here && (
        <button type="button" onClick={() => setLeaving(true)} className={ROW}>
          <span className="min-w-0 flex-1 font-bold text-white/80 [overflow-wrap:anywhere]">Leave {here.name}</span>
          <ChevronRight size={18} className="shrink-0 text-white/55" aria-hidden="true" />
        </button>
      )}
      {asking && here && <TakeOver group={here} close={() => setAsking(false)} />}
      {leaving && here && <LeaveSheet group={here} userId={userId} close={() => setLeaving(false)} />}
    </>
  );
}
