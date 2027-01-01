"use client";

import { useState } from "react";
import { Check } from "@/components/icons";
import { toast } from "sonner";
import PlayerAvatar from "@/components/PlayerAvatar";
import { useRouter } from "@/lib/groups/nav";
import { askGroup } from "./ask";
import { GO, PANEL } from "./GroupCard";
import type { Person } from "./People";

export default function NewHost({ people, banker, iHoldTheMoney }: { people: Person[]; banker: string; iHoldTheMoney: boolean }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Person | null>(null);
  const [money, setMoney] = useState(false);
  const [busy, setBusy] = useState(false);
  const theyHoldIt = picked?.name === banker;
  const ask = async () => {
    if (!picked) return;
    setBusy(true);
    const said = await askGroup("host", { member: picked.id, money: money && !theyHoldIt });
    if (!said.ok) {
      setBusy(false);
      return void toast.error(said.error);
    }
    toast.success(`${picked.name} has been asked`);
    router.replace("/admin/people");
    router.refresh();
  };
  const chip = (on: boolean) => `min-h-11 min-w-0 rounded-[14px] border px-3.5 py-2 text-[15px] font-bold transition-colors ${on ? "border-[#7DFF62]/70 bg-[#7DFF62]/15 text-[#7DFF62]" : "border-white/15 bg-black/30 text-white/80 hover:border-white/40"}`;
  return (
    <>
      <div role="group" aria-label="Who's the new host?" className={`${PANEL} mt-3.5 divide-y divide-white/[0.08] !py-1`}>
        {people.map((p) => (
          <button key={p.id} type="button" aria-pressed={p === picked} onClick={() => setPicked(p)} className="flex min-h-[62px] w-full items-center gap-3 text-left">
            <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size={44} className="shrink-0 rounded-full border-2 border-white/20" />
            <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-base font-extrabold">{p.name}</span><span className="text-[15px] text-white/65">{p.role === "cohost" ? "Co-host" : "Player"}</span></span>
            <span aria-hidden="true" className={`grid size-[30px] shrink-0 place-items-center rounded-full ${p === picked ? "bg-[#7DFF62] text-[#04140a]" : "border-2 border-white/20"}`}>{p === picked && <Check size={18} strokeWidth={3.5} />}</span>
          </button>
        ))}
      </div>
      {picked && (
        <section className={`${PANEL} rise-in mt-3.5`}>
          <h2 className="text-base font-extrabold">{theyHoldIt ? `${picked.name} already holds the money` : `${banker} still holds the money`}</h2>
          <p className="mt-0.5 text-[15px] leading-snug text-white/70">{theyHoldIt ? "So nothing changes there." : `That doesn't move by itself. Old nights stay with ${iHoldTheMoney ? "you" : banker} either way.`}</p>
          {!theyHoldIt && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" aria-pressed={!money} onClick={() => setMoney(false)} className={chip(!money)}>{iHoldTheMoney ? "Keep it with me" : `Keep it with ${banker}`}</button>
              <button type="button" aria-pressed={money} onClick={() => setMoney(true)} className={chip(money)}>Give it to {picked.name}</button>
            </div>
          )}
        </section>
      )}
      <div className="mt-6 grid gap-2.5">
        <button type="button" disabled={!picked || busy} onClick={() => void ask()} className={GO}>{busy ? "Asking…" : picked ? `Ask ${picked.name}` : "Pick somebody"}</button>
        {picked && <p className="text-center text-[15px] text-white/70">It changes when {picked.name} says yes.</p>}
      </div>
    </>
  );
}
