"use client";

// Things about the group itself that everybody in it should see wherever they
// are: it's closing, or you've been asked to host it. Also takes somebody who
// isn't in Toby's group to their own when they open the app's front page.

import { useEffect, useState } from "react";
import { useWholePath } from "@/lib/groups/nav";
import { CalendarX2, Crown } from "@/components/icons";
import { toast } from "sonner";
import { isLiveGameRoute } from "@/components/BottomTabBar";
import { codeIn, inGroup, isGroupPage, withoutGroup } from "@/lib/groups/address";
import { noteGroup } from "@/lib/groups/last";
import type { MyGroup } from "@/lib/groups/joining-db";
import { askGroup } from "./ask";
import { GO, PANEL, PLAIN, SMALL } from "./GroupCard";
import Sheet from "./Sheet";
import { forgetMyGroups, useMyGroups } from "./use-my-groups";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" });

export default function GroupNotices({ userId }: { userId: string | null }) {
  const path = useWholePath();
  const groups = useMyGroups(userId);
  const code = codeIn(path);
  useEffect(() => noteGroup(path), [path]);

  // Not from what was kept: they may have joined Toby's since.
  const sure = useMyGroups(userId, true);
  const lost = path === "/" && sure !== null && !sure.some((g) => g.code === null);
  useEffect(() => {
    if (lost) window.location.replace(sure?.[0] ? inGroup(sure[0].code, "/") : "/groups");
  }, [lost, sure]);

  const here = isGroupPage(withoutGroup(path)) && !isLiveGameRoute(withoutGroup(path)) ? groups?.find((g) => g.code === code) : undefined;
  if (!here) return null;
  return (
    <>
      {here.closes && <Closing group={here} closes={here.closes} />}
      {here.claim && <Claimed group={here} claim={here.claim} />}
      {here.askedToHost && <Asked group={here} by={here.askedToHost.by} money={here.askedToHost.money} />}
    </>
  );
}

const ROW = "relative z-10 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-yellow-400/35 bg-[#1d1a0c] px-4 py-2.5 md:px-6 xl:px-12";

function Closing({ group, closes }: { group: MyGroup; closes: string }) {
  const [busy, setBusy] = useState(false);
  const undo = async () => {
    setBusy(true);
    const said = await askGroup("close", { keep: true });
    setBusy(false);
    if (!said.ok) return void toast.error(said.error);
    toast.success(`${group.name} is staying`);
    forgetMyGroups();
  };
  return (
    <div role="status" className={ROW}>
      <CalendarX2 size={20} aria-hidden="true" className="shrink-0 text-yellow-300" />
      <p className="min-w-0 flex-1 text-[15px] leading-snug"><b className="text-[#E8C98F]">{group.name} closes on {day(closes)}.</b> {group.role === "host" ? "You can undo it until then." : "Everything in it goes, so save what you want to keep."}</p>
      {group.role === "host" && <button type="button" disabled={busy} onClick={() => void undo()} className={SMALL}>{busy ? "One moment…" : "Undo"}</button>}
    </div>
  );
}

function Claimed({ group, claim }: { group: MyGroup; claim: NonNullable<MyGroup["claim"]> }) {
  const [busy, setBusy] = useState(false);
  const host = group.role === "host";
  const stop = async () => {
    setBusy(true);
    const said = await askGroup("claim", { ask: false });
    setBusy(false);
    if (!said.ok) return void toast.error(said.error);
    toast.success(host ? "You're still the host" : "You've taken it back");
    forgetMyGroups();
  };
  return (
    <div role="status" className={ROW}>
      <Crown size={20} aria-hidden="true" className="shrink-0 text-yellow-300" />
      <p className="min-w-0 flex-1 text-[15px] leading-snug">
        {host ? <><b className="text-[#E8C98F]">Still hosting {group.name}?</b> {claim.by} takes over on {day(claim.on)} if you don&apos;t answer.</>
          : <><b className="text-[#E8C98F]">{claim.mine ? "You take" : `${claim.by} takes`} over as host on {day(claim.on)}</b> unless {group.host} says they&apos;re still here.</>}
      </p>
      {(host || claim.mine) && <button type="button" disabled={busy} onClick={() => void stop()} className={SMALL}>{busy ? "One moment…" : host ? "I'm still here" : "Take it back"}</button>}
    </div>
  );
}

function Asked({ group, by, money }: { group: MyGroup; by: string; money: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const answer = async (yes: boolean) => {
    setBusy(true);
    setWrong("");
    const said = await askGroup("host", { yes });
    if (!said.ok) {
      setBusy(false);
      return setWrong(said.error);
    }
    forgetMyGroups();
    // Being a host changes most pages, so start afresh.
    if (yes) return window.location.assign(inGroup(group.code, "/admin/people"));
    setOpen(false);
    toast.success(`${by} has been told`);
  };
  return (
    <>
      <div role="status" className={ROW}>
        <Crown size={20} aria-hidden="true" className="shrink-0 text-yellow-300" />
        <p className="min-w-0 flex-1 text-[15px] font-bold leading-snug text-[#E8C98F]">{by} wants you to host {group.name}</p>
        <button type="button" onClick={() => setOpen(true)} className={SMALL}>Answer</button>
      </div>
      {open && (
        <Sheet title={`Will you host ${group.name}?`} close={() => setOpen(false)}>
          <div className={`${PANEL} mt-4 divide-y divide-white/[0.08] !py-1`}>
            {[
              ["You'd run the group", "Its nights, its people and its settings"],
              money ? ["You'd hold the money too", `From now on. Nights so far are still settled the way they were.`] : ["The money doesn't move", "Whoever holds it now still does"],
              [`${by} would be a co-host`, "Until they leave"],
            ].map(([what, why]) => <p key={what} className="py-3 leading-tight"><span className="block text-base font-extrabold">{what}</span><span className="text-[15px] text-white/65">{why}</span></p>)}
          </div>
          {wrong && <p role="alert" className="mt-3 text-[15px] font-bold leading-snug text-red-300">{wrong}</p>}
          <div className="mt-4 grid gap-2.5">
            <button type="button" disabled={busy} onClick={() => void answer(true)} className={GO}>Yes, I&apos;ll host</button>
            <button type="button" disabled={busy} onClick={() => void answer(false)} className={PLAIN}>No thanks</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
