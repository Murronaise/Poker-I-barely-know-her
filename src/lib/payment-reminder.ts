// Pure helpers for the admin "Remind unpaid" push on a game's Payments tab
// (POST /api/push/payment-reminder). No I/O, so it's easy to unit-test.

import { computeLedger } from "./ledger";
import type { HistoricalGame } from "./historical-games";

export const PAYMENT_REMINDER_TITLE = "💸 Time to settle up";

/** One send per game per this long, unless the admin forces it. */
export const PAYMENT_REMINDER_COOLDOWN_MS = 12 * 60 * 60 * 1000;

/** Push body. `when` is a short date like "Sat 5 Dec". No amount on purpose. */
export function paymentReminderBody(when: string): string {
  return `You lost on ${when} — tap to mark it paid in the app.`;
}

/** Website path the notification opens: the game's Payments tab. */
export function paymentReminderUrl(gameId: string): string {
  return `/games/history/${encodeURIComponent(gameId)}?tab=payments`;
}

/** push_sends ref for a normal send: "<gameId>:<12h bucket>". */
export function paymentReminderRef(gameId: string, now: Date = new Date()): string {
  return `${gameId}:${Math.floor(now.getTime() / PAYMENT_REMINDER_COOLDOWN_MS)}`;
}

/** Escape LIKE wildcards (and the escape char itself) in a literal. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * LIKE pattern matching every payment-reminder ref of a game ("<id>:%").
 * Not a range: with an ICU collation ';' sorts before ':', so a
 * gte "<id>:" / lt "<id>;" range is always empty.
 */
export function paymentReminderRefLike(gameId: string): string {
  return `${escapeLike(gameId)}:%`;
}

export type PaymentReminderSelection = {
  /** Unpaid losers, as written on the roster. */
  unpaidNames: string[];
  /** Unpaid losers with no account that has push set up (chase on WhatsApp). */
  notReachable: string[];
  /** Account ids to push, de-duplicated. */
  recipientUserIds: string[];
};

/**
 * Who should get the reminder for one game: players who lost (a net amount
 * owed to the host, the same figure the ledger and Payments tab use, food
 * included), are not ticked off in game_settlements, and have no pending
 * "I've paid" claim. The host is never included.
 *
 * `userIdsByName` is resolvePlayerUserIds' output (lower-cased name → account
 * ids); `reachableUserIds` is everyone with a phone-app token or web push
 * subscription. A loser with no reachable account goes to `notReachable`.
 */
export function selectPaymentReminderRecipients(input: {
  game: HistoricalGame;
  settledKeys: ReadonlySet<string>;
  pendingClaimKeys: ReadonlySet<string>;
  userIdsByName: ReadonlyMap<string, readonly string[]>;
  reachableUserIds: ReadonlySet<string>;
}): PaymentReminderSelection {
  const { game, settledKeys, pendingClaimKeys, userIdsByName, reachableUserIds } = input;

  // A pending claim is treated like settled, exactly as the weekly cron does.
  const skip = new Set<string>([...settledKeys, ...pendingClaimKeys]);
  const ledger = computeLedger([game], new Map([[game.id, skip]]));

  const unpaidNames: string[] = [];
  const notReachable: string[] = [];
  const recipients = new Set<string>();
  ledger.forEach((entry, key) => {
    // computeLedger already drops the host; negative = owes the host.
    if (entry.outstandingPence >= 0) return;
    unpaidNames.push(entry.displayName);
    const reachable = (userIdsByName.get(key) ?? []).filter((id) => reachableUserIds.has(id));
    if (reachable.length === 0) {
      notReachable.push(entry.displayName);
      return;
    }
    reachable.forEach((id) => recipients.add(id));
  });

  return { unpaidNames, notReachable, recipientUserIds: Array.from(recipients) };
}
