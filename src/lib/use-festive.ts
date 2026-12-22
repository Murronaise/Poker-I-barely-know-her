"use client";

import { useSyncExternalStore } from "react";
import { isFestive } from "@/lib/festive";

const noopSubscribe = () => () => {};
const onThisDevice = () => isFestive(new Date());
const onTheServer = () => false;

/**
 * True while the festive look is on. Always false while the server draws the
 * page (a saved page could be from another month), so the decorations appear
 * once the page is up and running.
 */
export function useFestive(): boolean {
  return useSyncExternalStore(noopSubscribe, onThisDevice, onTheServer);
}
