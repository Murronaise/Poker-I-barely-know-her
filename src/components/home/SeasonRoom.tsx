"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import Picture from "@/components/Picture";
import { seasonRoom } from "@/lib/season-room";

const never = () => () => {};
const today = () => seasonRoom(new Date());

/** When the page was made. */
export const PageMadeAt = createContext<string | null>(null);

/**
 * The basement behind Home's next game card, dressed for the time of year. It's
 * in the page from the start, by the clock the page was made with, then checked
 * against today's: a saved page could be from another month. It takes no room,
 * so nothing moves.
 */
export default function SeasonRoom() {
  const made = useContext(PageMadeAt);
  const room = useSyncExternalStore(never, today, () => (made ? seasonRoom(new Date(made)) : null));
  if (!room) return null;
  return (
    <span aria-hidden="true" className="season-room">
      <Picture name={room} eager first className="absolute -right-[62px] -top-[34px] w-[430px] max-w-none md:-top-[60px] md:right-0 md:w-[430px]" />
    </span>
  );
}
