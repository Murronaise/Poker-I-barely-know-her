"use client";

// On Me: which groups you're in, leaving this one, and what to do if its host has disappeared.

import { useState } from "react";
import { Brass } from "@/components/icons";
import Row, { ROW, RowWords } from "@/components/vault/Row";
import { useWholePath } from "@/lib/groups/nav";
import { codeIn } from "@/lib/groups/address";
import LeaveSheet from "./LeaveSheet";
import TakeOver from "./TakeOver";
import { useMyGroups } from "./use-my-groups";

export default function GroupRows({ userId }: { userId: string }) {
  const groups = useMyGroups(userId);
  const code = codeIn(useWholePath());
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const here = groups?.find((g) => g.code === code);
  return (
    <>
      <Row icon="group" title="Your groups" detail="Join another, or start your own" href="/groups" />
      {here?.canClaim && (
        <button type="button" onClick={() => setAsking(true)} className={ROW}>
          <Brass name="host" size={27} />
          <RowWords title={`Can't get hold of ${here.host}?`} detail="Ask to take over as the host" />
        </button>
      )}
      {here && (
        <button type="button" onClick={() => setLeaving(true)} className={ROW}>
          <Brass name="leave" size={27} />
          <RowWords title={`Leave ${here.name}`} />
        </button>
      )}
      {asking && here && <TakeOver group={here} close={() => setAsking(false)} />}
      {leaving && here && <LeaveSheet group={here} userId={userId} close={() => setLeaving(false)} />}
    </>
  );
}
