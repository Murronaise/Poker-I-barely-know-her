"use client";

// Running a night with no signal. For hosts, the service worker (public/sw.js)
// keeps a copy of "Start a game" and the live table on the phone, so both open
// without a connection. This is the page's side of that, plus the few lists
// those pages need. The night itself is kept by live-game-store.ts.

const MARK = "tableKeptAt";
const LIST = "noSignal:";
/** How long before the copy's made again, so it doesn't fall far behind the site. */
const REFRESH_AFTER_MS = 6 * 60 * 60 * 1000;

const read = (key: string): string | null => {
  try {
    return typeof window === "undefined" ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** Hosts only: have the phone keep a copy, if it hasn't lately. Never holds anything up. */
export function keepTableOnPhone(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || navigator.onLine === false) return;
  if (Date.now() - Number(read(MARK) ?? 0) < REFRESH_AFTER_MS) return;
  void navigator.serviceWorker.ready.then((reg) => {
    const answer = new MessageChannel();
    answer.port1.onmessage = (e) => {
      try {
        if (e.data?.ok) localStorage.setItem(MARK, String(Date.now()));
      } catch {
        /* storage is off: it's just made again next time */
      }
    };
    reg.active?.postMessage({ type: "KEEP_TABLE" }, [answer.port2]);
  });
}

/** Logged out: take it all off this phone. */
export function forgetTableOnPhone(): void {
  try {
    for (const key of Object.keys(localStorage)) if (key === MARK || key.startsWith(LIST)) localStorage.removeItem(key);
  } catch {
    /* nothing kept */
  }
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.controller?.postMessage({ type: "FORGET_TABLE" });
}

export const isTableOnPhone = (): boolean => read(MARK) !== null;

/** Remember a list for a night with no signal. */
export function keepList<T>(name: string, value: T): T {
  try {
    localStorage.setItem(LIST + name, JSON.stringify(value));
  } catch {
    /* full, or storage is off */
  }
  return value;
}

export function keptList<T>(name: string, otherwise: T): T {
  try {
    const raw = read(LIST + name);
    return raw === null ? otherwise : (JSON.parse(raw) as T);
  } catch {
    return otherwise;
  }
}
