"use client";

// The host's gone quiet, and somebody has to run the nights.

import { useState } from "react";
import { toast } from "sonner";
import type { MyGroup } from "@/lib/groups/joining-db";
import { askGroup } from "./ask";
import { GO, PANEL, QUIET } from "./GroupCard";
import Sheet from "./Sheet";
import { forgetMyGroups } from "./use-my-groups";

export default function TakeOver({ group, close }: { group: MyGroup; close: () => void }) {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const ask = async () => {
    setBusy(true);
    setWrong("");
    const said = await askGroup("claim", { ask: true });
    if (!said.ok) {
      setBusy(false);
      return setWrong(said.error);
    }
    forgetMyGroups();
    toast.success(`${group.host} has been asked`);
    close();
  };
  return (
    <Sheet title={`Take over from ${group.host}?`} close={close}>
      <div className={`${PANEL} mt-4 divide-y divide-white/[0.08] !py-1`}>
        {[
          [`${group.host} gets two weeks to answer`, "They'll see it whenever they open the group, and get an alert if they have them on"],
          ["If they don't, you're the host", `${group.host} stays on as a co-host`],
          ["The money doesn't move", "Whoever holds it now still does. You can change that once you're the host"],
          [`Everybody in ${group.name} can see you've asked`, "You can take it back at any time"],
        ].map(([what, why]) => <p key={what} className="py-3 leading-tight"><span className="block text-base font-extrabold">{what}</span><span className="text-[15px] text-white/65">{why}</span></p>)}
      </div>
      {wrong && <p role="alert" className="mt-3 text-[15px] font-bold leading-snug text-red-300">{wrong}</p>}
      <div className="mt-4 grid gap-2.5">
        <button type="button" disabled={busy} onClick={() => void ask()} className={GO}>{busy ? "Asking…" : "Ask to take over"}</button>
        <button type="button" onClick={close} className={QUIET}>Not now</button>
      </div>
    </Sheet>
  );
}
