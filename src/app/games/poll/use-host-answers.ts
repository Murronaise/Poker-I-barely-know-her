// The host's side of "Who's said what" (5.10): everyone there is to answer for,
// and what happens when a host taps an answer. PollsCalendarClient still holds
// the votes themselves; this hands it each one that's saved.

import { askSite } from "@/lib/groups/ask-site";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import type { Answer } from "@/lib/host-answers";
import type { PollOption, Rsvp, RsvpResponse } from "@/lib/polls";
import { answerRows, personKey, planTap, savedMessage, theirOwnQuestion, undoOf, type AnswerPerson } from "./answers";
import { makeAnswerQueue, unsavedTaps, type AnswerJob, type SaveResult } from "./answer-queue";

export type SavedAnswers = { userId: string; playerName: string; photo: string | null; optionIds: string[]; rsvps: Rsvp[] };

const SAVE_TIMEOUT_MS = 15_000;
// One pop-up at a time, always about the last tap: a second one would cover the first one's Undo.
// `action` is here to clear it, as a pop-up that's replaced otherwise keeps the old one's button.
const POPUP = { id: "host-answer", duration: 6000, action: undefined };

async function save({ person, changes, message }: AnswerJob): Promise<SaveResult> {
  try {
    const res = await askSite("/api/admin/answers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ playerName: person.name, answers: changes, undo: message === null }),
      signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => null)) as SaveResult | null;
    if (res.ok && json?.ok) return json;
    return { ok: false, error: (json && !json.ok && json.error) || "That didn't save. Try again in a minute." };
  } catch {
    return { ok: false, error: "That didn't save. Check your signal, then try again." };
  }
}

/** Everyone there is to answer for, or null if that couldn't be read. */
async function readPeople(): Promise<AnswerPerson[] | null> {
  try {
    const res = await askSite("/api/admin/answers");
    const json = (await res.json()) as { people?: AnswerPerson[]; error?: string };
    if (!json.people) throw new Error(json.error);
    return json.people;
  } catch (err) {
    console.warn("[polls] couldn't read who to answer for:", err);
    return null;
  }
}

export function useHostAnswers({ hostId, rsvps, onSaved, reread }: {
  /** The host using the page, or null for everyone else, who gets none of this. */
  hostId: string | null;
  rsvps: readonly Rsvp[];
  onSaved: (saved: SavedAnswers) => void;
  /** Reads everyone's votes again. Never throws. */
  reread: () => Promise<void>;
}) {
  const [people, setPeople] = useState<AnswerPerson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [jobs, setJobs] = useState<readonly AnswerJob[]>([]);
  const unsaved = useMemo(() => unsavedTaps(jobs), [jobs]);

  const queue = useMemo(
    () =>
      makeAnswerQueue({
        save,
        change: setJobs,
        saved: ({ person, changes, addedBy, message }, { userId, playerName, rsvps: rows }, add) => {
          setPeople((all) => all && all.map((p) => (personKey(p) === personKey(person) ? { ...p, userId } : p)));
          onSaved({ userId, playerName, photo: person.photo, optionIds: changes.map((c) => c.optionId), rsvps: rows });
          if (message === null) return;
          toast.success(message, {
            ...POPUP,
            action: { label: "Undo", onClick: () => add({ person, changes: undoOf(changes, addedBy), addedBy, message: null }) },
          });
        },
        failed: async (error) => {
          toast.error(error, POPUP);
          await reread();
        },
      }),
    [onSaved, reread],
  );

  /** Reads the list of people. Keeps the one it has if that fails. */
  const load = useCallback(
    () =>
      readPeople().then((read) => {
        setFailed(!read);
        // A login made for someone while this was being read won't be in it.
        if (read) setPeople((now) => read.map((p) => (p.userId ? p : { ...p, userId: now?.find((n) => n.name === p.name)?.userId ?? null })));
      }),
    [],
  );
  useEffect(() => {
    if (hostId) void load();
  }, [hostId, load]);

  /** In, Maybe or Out was tapped, for one night or (from a button for every night) several. */
  const tap = async (person: AnswerPerson, nights: readonly PollOption[], says: readonly (Answer | null)[], response: RsvpResponse) => {
    const mine = person.userId === hostId;
    const { changes, theirs } = planTap(says, nights, response, mine);
    if (changes.length === 0) {
      if (nights.length === 1) toast.info(`That's ${person.name}'s own vote, so only they can take it away.`, POPUP);
      return;
    }
    if (theirs.length > 0 && !(await askToConfirm(theirOwnQuestion(person.name, theirs, response)))) return;
    queue.add({ person, changes, addedBy: mine ? null : hostId, message: savedMessage(person.name, nights, changes[0].response, mine) });
  };

  return {
    /** Null until the list's been read. */
    people,
    failed,
    load,
    tap,
    rowsFor: (nights: readonly PollOption[]) => answerRows(people ?? [], nights, rsvps, unsaved),
    markInvited: (name: string) => setPeople((all) => all && all.map((p) => (p.name === name ? { ...p, invited: true } : p))),
  };
}
export type HostAnswers = ReturnType<typeof useHostAnswers>;
