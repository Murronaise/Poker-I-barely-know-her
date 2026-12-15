// The ONE definition of "did this player win (or lose) this night".
//
// A night is a win only when the player finished strictly UP: net profit
// (cash-out minus buy-in, food excluded) above £0. Break-even (net exactly
// £0) is neither a win nor a loss. Every win count, win rate, streak and
// badge in the app must go through these helpers so the leaderboards, the
// season tables, the profile pages and the badges can never disagree.
//
// The half-penny tolerance absorbs floating-point dust from adding and
// subtracting pounds-and-pence (e.g. 0.1 + 0.2 - 0.3), so a night that is
// "really" £0.00 never flips to a win or a loss by accident.

/** Half a penny, in pounds. Amounts closer to £0 than this count as £0. */
export const WIN_EPS = 0.005;

/** A win: net profit strictly more than £0. */
export function isWin(net: number): boolean {
  return net > WIN_EPS;
}

/** A loss: net strictly less than £0. */
export function isLoss(net: number): boolean {
  return net < -WIN_EPS;
}

/** Break-even: neither a win nor a loss. */
export function isBreakEven(net: number): boolean {
  return !isWin(net) && !isLoss(net);
}
