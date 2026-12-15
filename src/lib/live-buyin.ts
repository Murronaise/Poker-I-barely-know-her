// The buy-in chosen on the create-game form ("Pre-fill every player with")
// and how it reaches the live table. Kept as plain functions so it can be
// tested without rendering the board.

export type StartingPlayer = {
  name: string;
  buyIn: number;
  foodSpend: number;
  cashOut: number | null;
};

/**
 * The night's pre-filled buy-in. A brand-new game carries it in the URL
 * (`?buyin=25`); a game reopened later as a bare `/games/<id>` (resumed from
 * the home screen, or on another device) has no query string, so the value
 * saved inside the game's snapshot is used instead. 0 means "none chosen".
 */
export function resolveDefaultBuyIn(
  queryValue: string | null,
  savedDefault: number | undefined,
): number {
  const fromUrl = parseFloat(queryValue || "0");
  if (Number.isFinite(fromUrl) && fromUrl > 0) return fromUrl;
  return savedDefault && savedDefault > 0 ? savedDefault : 0;
}

/** The table a new game opens with: everyone starts on the pre-filled buy-in. */
export function startingRoster(names: string[], buyIn: number): StartingPlayer[] {
  const roster = names.length > 0 ? names : ["Player A", "Player B"];
  return roster.map((name) => ({ name, buyIn, foodSpend: 0, cashOut: null }));
}

/** What the "Add player" dialog's buy-in box starts with. */
export function addPlayerBuyInText(defaultBuyIn: number): string {
  return defaultBuyIn > 0 ? String(defaultBuyIn) : "";
}
