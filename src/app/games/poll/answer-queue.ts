// Saves a host's taps one after another, so a quick run of them can't overtake
// each other. If one can't be saved, whatever was tapped after it was going by
// it, so that all goes back too.

import type { Answer, AnswerChange } from "@/lib/host-answers";
import type { Rsvp } from "@/lib/polls";
import { slot, type AnswerPerson, type Unsaved } from "./answers";

export type AnswerJob = {
  person: AnswerPerson;
  changes: AnswerChange[];
  /** The host, or null when it's their own answer. */
  addedBy: string | null;
  /** What to say once it's saved. Null for an Undo, which says nothing. */
  message: string | null;
};
export type SaveResult = { ok: true; userId: string; playerName: string; rsvps: Rsvp[] } | { ok: false; error: string };

/** What the taps in the queue make of things, for showing before they're saved. */
export function unsavedTaps(jobs: readonly AnswerJob[]): Unsaved {
  const taps = new Map<string, Answer | null>();
  for (const { person, changes, addedBy } of jobs) {
    for (const c of changes) {
      taps.set(slot(c.optionId, person), c.response && { response: c.response, addedBy: c.addedBy === undefined ? addedBy : c.addedBy });
    }
  }
  return taps;
}

export function makeAnswerQueue(on: {
  save: (job: AnswerJob) => Promise<SaveResult>;
  /** The queue's changed: here's everything still to be saved, oldest first. */
  change: (jobs: readonly AnswerJob[]) => void;
  saved: (job: AnswerJob, result: SaveResult & { ok: true }, add: (job: AnswerJob) => void) => void;
  failed: (error: string) => Promise<void>;
}) {
  let jobs: readonly AnswerJob[] = [];
  let busy = false;
  const set = (next: readonly AnswerJob[]) => on.change((jobs = next));

  const run = async () => {
    if (busy) return;
    busy = true;
    while (jobs.length > 0) {
      const [job] = jobs;
      const result = await on.save(job);
      set(result.ok ? jobs.slice(1) : []);
      if (result.ok) on.saved(job, result, add);
      else await on.failed(result.error);
    }
    busy = false;
  };
  const add = (job: AnswerJob) => {
    set([...jobs, job]);
    void run();
  };
  return { add };
}
