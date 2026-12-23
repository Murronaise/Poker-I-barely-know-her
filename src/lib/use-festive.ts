"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import { isFestive } from "@/lib/festive";
import { cardsOf, clothOf, startingLook, type Night, type TableLook } from "@/lib/table-looks";

// The look on the table on this screen; null everywhere else in the app.
let worn: TableLook | null = null;
const readers = new Set<() => void>();
const subscribe = (tell: () => void) => {
  readers.add(tell);
  return () => {
    readers.delete(tell);
  };
};

// The colours hang off <html>, because the table's sheets are attached to <body>.
function wear(look: TableLook | null) {
  worn = look;
  const page = document.documentElement;
  if (look) {
    page.dataset.tableLook = clothOf(look);
    const cards = cardsOf(look);
    if (page.dataset.cardBack !== cards) {
      page.dataset.cardBack = cards;
      // Fetched now, so the first deal isn't blank cards.
      new Image().src = `/looks/back-${cards}.svg`;
    }
  } else {
    delete page.dataset.tableLook;
    delete page.dataset.cardBack;
  }
  readers.forEach((tell) => tell());
}

/**
 * Dresses the table, watch or TV screen for as long as it's up. Null is no game
 * to show yet; undefined is one saved by an older build, without a look, which
 * gets whatever a new game would start with.
 */
export function useWearLook(look: TableLook | null | undefined): void {
  useLayoutEffect(() => wear(look === undefined ? startingLook(new Date(), null) : look), [look]);
  useLayoutEffect(() => () => wear(null), []);
}

const nightNow = (): Night | null => worn?.night ?? (isFestive(new Date()) ? "christmas" : null);
const starNow = () => worn?.star ?? null;
const onTheServer = () => null;

/**
 * The special night this screen is decorated for: the table's own, or Christmas
 * all over the app in December. Always null while the server draws the page (a
 * saved page could be from another month), so the decorations appear once the
 * page is up and running.
 */
export function useNight(): Night | null {
  return useSyncExternalStore(subscribe, nightNow, onTheServer);
}

/** The hat a photo wears. On a birthday that's only for whoever's birthday it is. */
export function useHat(name?: string): Night | null {
  const night = useNight();
  const star = useSyncExternalStore(subscribe, starNow, onTheServer);
  return night === "birthday" && name !== undefined && name !== star ? null : night;
}

/** True while the Christmas look is on. */
export function useFestive(): boolean {
  return useNight() === "christmas";
}
