// Who gets the game-weekend and game-day reminder pushes (pure, no I/O).
//
// Kept apart from the senders (rsvp-reminders.ts, game-day-reminders.ts) so
// the rules can be unit tested without a database.

export type ReminderRsvp = { user_id: string; response: string; poll_option_id?: string };

/**
 * Monday "Poker weekend coming up" nudge. Everyone reachable gets it except
 * people who are already in (a "yes" on any night) and people who have
 * answered "no" to EVERY night of the weekend. "Maybe" voters and people
 * who answered only some nights still get it.
 */
export function selectWeekendReminderRecipients(input: {
  reachableUserIds: readonly string[];
  /** Every calendar option (night) of the weekend. */
  optionIds: readonly string[];
  rsvps: readonly ReminderRsvp[];
}): { recipients: string[]; inCount: number } {
  const nights = new Set(input.optionIds);
  const yes = new Set<string>();
  const noNights = new Map<string, Set<string>>();
  for (const r of input.rsvps) {
    if (r.response === "yes") yes.add(r.user_id);
    else if (r.response === "no" && r.poll_option_id) {
      const set = noNights.get(r.user_id) ?? new Set<string>();
      set.add(r.poll_option_id);
      noNights.set(r.user_id, set);
    }
  }
  const noToEverything = (userId: string): boolean => {
    const said = noNights.get(userId);
    if (!said || nights.size === 0) return false;
    for (const id of nights) if (!said.has(id)) return false;
    return true;
  };
  const recipients = input.reachableUserIds.filter(
    (uid) => !yes.has(uid) && !noToEverything(uid),
  );
  return { recipients, inCount: yes.size };
}

/**
 * "Poker tonight" game-day alert. Three groups get it:
 *   in          said yes on some option that day   ("See you there!")
 *   maybe       no yes, but said maybe              ("You said maybe. Are you in?")
 *   unanswered  no answer at all                    ("Are you in?")
 * People whose answers are all "no" are left alone. yes beats maybe beats no
 * when someone answered more than one option on the date.
 */
export function selectGameDayGroups(input: {
  reachableUserIds: readonly string[];
  rsvps: readonly ReminderRsvp[];
}): { in: string[]; maybe: string[]; unanswered: string[]; inCount: number } {
  const yes = new Set<string>();
  const maybe = new Set<string>();
  const answered = new Set<string>();
  for (const r of input.rsvps) {
    answered.add(r.user_id);
    if (r.response === "yes") yes.add(r.user_id);
    else if (r.response === "maybe") maybe.add(r.user_id);
  }
  return {
    in: input.reachableUserIds.filter((id) => yes.has(id)),
    maybe: input.reachableUserIds.filter((id) => !yes.has(id) && maybe.has(id)),
    unanswered: input.reachableUserIds.filter((id) => !answered.has(id)),
    inCount: yes.size,
  };
}
