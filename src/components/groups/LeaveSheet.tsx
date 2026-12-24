"use client";

// Leaving the group whose page this is. What you owe is worked out the same way
// as on Me, and it stays.

import { useState } from "react";
import type { MyGroup } from "@/lib/groups/joining-db";
import { forgetGroup } from "@/lib/groups/last";
import Link from "@/lib/groups/nav";
import { formatMoneyPence } from "@/lib/money";
import { useMyBalance } from "@/lib/use-my-balance";
import { askGroup } from "./ask";
import { GO, PANEL, PLAIN, QUIET, RED, SMALL, WARN } from "./GroupCard";
import Sheet from "./Sheet";
import { forgetMyGroups } from "./use-my-groups";

export default function LeaveSheet({ group, userId, close }: { group: MyGroup; userId: string; close: () => void }) {
  const { loading, loadFailed, accounts } = useMyBalance(userId);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const leave = async () => {
    setBusy(true);
    setWrong("");
    const said = await askGroup("leave", {});
    if (!said.ok) {
      setBusy(false);
      return setWrong(said.error);
    }
    forgetMyGroups();
    forgetGroup();
    // A whole new page, with nothing left over from the group.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/groups");
  };

  if (group.role === "host") {
    return (
      <Sheet title="You're the host" close={close}>
        <p className="mt-2 text-base leading-snug text-white/75">Somebody else needs to take over before you can leave {group.name}.</p>
        <div className="mt-5 grid gap-2.5">
          <Link href="/admin/people/host" onClick={close} className={GO}>Pick a new host</Link>
          <button type="button" onClick={close} className={QUIET}>Not now</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={`Leave ${group.name}?`} close={close}>
      {loading && <div role="status" className={`${PANEL} mt-4 text-[15px] text-white/70`}>Checking what you owe…</div>}
      {loadFailed && <div className={`${WARN} mt-4 text-[15px] leading-snug`}>We couldn&apos;t check if you owe anything. If you do, leaving doesn&apos;t clear it.</div>}
      {accounts.map((a) => (
        <div key={a.hostName} className={`${WARN} mt-4`}>
          <p className="text-base font-extrabold text-[#fde68a]">{a.owes ? `You still owe ${a.hostName}` : `${a.hostName} still owes you`} {formatMoneyPence(Math.abs(a.total))}</p>
          <p className="text-[15px] leading-snug text-white/75">{a.owes ? `Leaving doesn't clear it. ${a.hostName} will still see it.` : `${a.hostName} will still see it, but you won't.`}</p>
          {a.owes && <Link href="/account#balance" onClick={close} className={`${SMALL} mt-3 w-full`}>Pay it first</Link>}
        </div>
      ))}
      <div className={`${PANEL} mt-3 divide-y divide-white/[0.08] !py-1`}>
        {[["Your nights stay", "So everybody else's totals are still right"], ["You won't see the group any more", "The host can let you back in"]].map(([what, why]) => (
          <p key={what} className="py-3 leading-tight"><span className="block text-base font-extrabold">{what}</span><span className="text-[15px] text-white/65">{why}</span></p>
        ))}
      </div>
      {wrong && <p role="alert" className="mt-3 text-[15px] font-bold leading-snug text-red-300">{wrong}</p>}
      <div className="mt-4 grid gap-2.5">
        <button type="button" onClick={close} className={PLAIN}>Stay</button>
        <button type="button" disabled={busy || loading} onClick={() => void leave()} className={RED}>{busy ? "Leaving…" : "Leave the group"}</button>
      </div>
    </Sheet>
  );
}
