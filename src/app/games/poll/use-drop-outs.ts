// Hosts only: who's pulled out of a locked-in night, and who's been asked instead (5.13).

import { askSite } from "@/lib/groups/ask-site";
import { useEffect, useState } from "react";
import type { DropOuts } from "@/lib/drop-out-words";

async function readDropOuts(date: string): Promise<DropOuts | null> {
  try {
    const res = await askSite(`/api/admin/drop-outs?date=${date}`);
    const json = (await res.json()) as { dropOuts?: DropOuts; error?: string };
    if (!json.dropOuts) throw new Error(json.error);
    return json.dropOuts;
  } catch (err) {
    console.warn("[polls] couldn't read who's pulled out:", err);
    return null;
  }
}

/**
 * For the night a host's looking at, or null for none. It's read again whenever `answers` changes, which
 * is anything that does when the night's answers do. Undefined until it's been read, null if it can't be.
 */
export function useDropOuts(date: string | null, answers: string): DropOuts | null | undefined {
  const [read, setRead] = useState<{ date: string; dropOuts: DropOuts | null } | null>(null);
  useEffect(() => {
    if (!date) return;
    let old = false;
    void readDropOuts(date).then((dropOuts) => {
      // If it can't be read again, what it said last time stays.
      if (!old) setRead((was) => (dropOuts || was?.date !== date ? { date, dropOuts } : was));
    });
    return () => {
      old = true;
    };
  }, [date, answers]);
  return read && read.date === date ? read.dropOuts : undefined;
}
