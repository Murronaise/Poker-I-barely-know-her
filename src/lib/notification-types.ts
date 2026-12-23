// Notification types a player can switch on/off (Account page →
// NotificationSettings card). Shared by the client card and the server
// senders, so keep it free of server-only imports.
//
// Each type maps to a boolean column of public.notification_preferences
// (supabase/migrations/create_notification_preferences.sql). No row, or a
// missing table, means every type is on.

export type NotificationType =
  | "rsvp-reminder"
  | "game-confirmed"
  | "results"
  | "money-owed"
  | "game-day";

export type NotificationPrefColumn =
  | "rsvp_reminders"
  | "game_confirmed"
  | "results"
  | "money_owed"
  | "game_day";

export const NOTIFICATION_TYPES: readonly {
  type: NotificationType;
  column: NotificationPrefColumn;
  label: string;
  description: string;
}[] = [
  {
    type: "rsvp-reminder",
    column: "rsvp_reminders",
    label: "RSVP reminders",
    description: "Monday before a game weekend, if you haven't picked your days",
  },
  {
    type: "game-confirmed",
    column: "game_confirmed",
    label: "Game confirmed",
    description: "When a date is locked in, or you said maybe and someone drops out",
  },
  {
    type: "game-day",
    column: "game_day",
    label: "Game day",
    description: "Morning of a confirmed game, unless you said you're out",
  },
  {
    type: "results",
    column: "results",
    label: "Results",
    description: "When a game you played is settled, or you set a new personal best",
  },
  {
    type: "money-owed",
    column: "money_owed",
    label: "Money owed",
    description: "Weekly nudge while you owe the pot",
  },
];

export function prefColumnFor(type: NotificationType): NotificationPrefColumn {
  const entry = NOTIFICATION_TYPES.find((t) => t.type === type);
  if (!entry) throw new Error(`unknown notification type: ${type}`);
  return entry.column;
}

export type NotificationPrefs = Record<NotificationPrefColumn, boolean>;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  rsvp_reminders: true,
  game_confirmed: true,
  results: true,
  money_owed: true,
  game_day: true,
};
