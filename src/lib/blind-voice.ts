// The voice that calls the blinds. It's the phone's own voice, so there's
// nothing to download, and it's off until somebody switches it on for that
// screen (Sound settings). Words come from the level's own label, the same one
// in the night's story, so the host's table, phones and the TV all say the same.

import { CURRENCIES, settingsHere } from "./groups/settings";
import { getSoundSettings } from "./sound-pack";

/** "40p" as somebody would say it: "40 pence". Chips ("1,000") are just the number. */
export function spokenAmount(amount: string): string {
  const pence = amount.match(/^([\d.]+)p$/);
  const { one, many, small, symbol } = CURRENCIES[settingsHere().currency];
  if (pence) return `${pence[1]} ${small}`;
  const pounds = amount.startsWith(symbol) ? amount.slice(symbol.length).match(/^([\d,]+)(?:\.(\d\d))?$/) : null;
  if (!pounds) return amount.replace(/,/g, "");
  const whole = pounds[1].replace(/,/g, "");
  const rest = Number(pounds[2] ?? 0);
  if (whole === "0") return `${rest} ${small}`;
  return `${whole} ${whole === "1" ? one : many}${rest ? ` ${rest}` : ""}`;
}

/** What to say for a level's label, or null when it isn't one we know. */
export function spokenLevel(label: string): string | null {
  const rest = label.match(/^Break · (\d+) min/);
  if (rest) return `Break time. ${rest[1]} ${rest[1] === "1" ? "minute" : "minutes"}.`;
  const blinds = label.match(/^Level \d+ · ([^/\s]+)\s*\/\s*([^/\s]+)/);
  return blinds ? `Blinds are up. ${spokenAmount(blinds[1])}, ${spokenAmount(blinds[2])}.` : null;
}

export const ONE_MINUTE = "One minute left.";

export const canSpeak = () =>
  typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

let waiting: ReturnType<typeof setTimeout> | null = null;

/** Say it after the chime has had its moment. Only the newest thing gets said. */
export function say(words: string | null, delayMs = 1200) {
  const { voice, muted } = getSoundSettings();
  if (!words || !voice || muted || !canSpeak()) return;
  if (waiting) clearTimeout(waiting);
  waiting = setTimeout(() => {
    waiting = null;
    const now = getSoundSettings();
    if (!now.voice || now.muted) return;
    try {
      const line = new SpeechSynthesisUtterance(words);
      line.lang = "en-GB";
      line.rate = 0.95;
      line.volume = now.volume;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(line);
    } catch {
      /* never break the table over a voice */
    }
  }, delayMs);
}

/** Stop talking at once: the voice or the sound was switched off. */
export function hush() {
  if (waiting) clearTimeout(waiting);
  waiting = null;
  if (canSpeak()) window.speechSynthesis.cancel();
}

/** An iPhone only lets a page talk once a tap has made it. Call with the first tap. */
export function letItSpeak() {
  if (!getSoundSettings().voice || !canSpeak()) return;
  try {
    const nothing = new SpeechSynthesisUtterance(" ");
    nothing.volume = 0;
    window.speechSynthesis.speak(nothing);
  } catch {
    /* no voice here */
  }
}
