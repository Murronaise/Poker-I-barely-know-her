// On its own, without React, because code the server loads uses it too.

export const STANDALONE_QUERY = "(display-mode: standalone)";

/** Is the app running from the home screen, rather than in a browser tab? */
export function isRunningStandalone(): boolean {
  if (window.matchMedia(STANDALONE_QUERY).matches) return true;
  // iOS Safari's legacy flag, still the most reliable signal on older iOS.
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
