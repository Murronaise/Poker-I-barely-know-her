"use client";

import { useId, useState } from "react";
import { toast } from "sonner";
import Link, { useRouter } from "@/lib/groups/nav";
import { GROUP_NAME_MAX } from "@/lib/groups/settings";
import { askGroup } from "./ask";
import { BOX, PANEL, QUIET, RED, SMALL } from "./GroupCard";
import { forgetMyGroups } from "./use-my-groups";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function CloseGroup({ name, day }: { name: string; day: string }) {
  const id = useId();
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const close = async () => {
    setBusy(true);
    const said = await askGroup("close", { name: typed.trim() });
    if (!said.ok) {
      setBusy(false);
      return void toast.error(said.error);
    }
    forgetMyGroups();
    toast.success(`${name} closes on ${day}. Everybody's been told.`);
    router.replace("/");
    router.refresh();
  };
  return (
    <>
      <div className={`${PANEL} mt-3.5 flex items-center gap-3`}>
        <p className="min-w-0 flex-1 leading-tight"><span className="block text-base font-extrabold">Keep a copy</span><span className="text-[15px] text-white/65">Every night in a spreadsheet</span></p>
        <Link href="/api/admin/export" download prefetch={false} className={SMALL}>Save it</Link>
      </div>
      <div className={`${PANEL} mt-3.5`}>
        <label htmlFor={id} className="block text-base font-extrabold">Type the group&apos;s name to be sure</label>
        <input id={id} value={typed} maxLength={GROUP_NAME_MAX} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} placeholder={name} className={`${BOX} mt-2.5`} />
      </div>
      <div className="mt-6 grid gap-2.5">
        <p className="text-center text-[15px] text-white/70">It closes on {day}. Until then you can undo it.</p>
        <button type="button" disabled={busy || !same(typed, name)} onClick={() => void close()} className={RED}>{busy ? "Closing…" : "Close the group"}</button>
        <Link href="/admin/group" replace className={QUIET}>Keep it</Link>
      </div>
    </>
  );
}
