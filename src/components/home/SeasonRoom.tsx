"use client";

import { useSyncExternalStore } from "react";
import Picture from "@/components/Picture";
import { seasonRoom } from "@/lib/season-room";

const never = () => () => {};
const today = () => seasonRoom(new Date());
const onTheServer = () => null;

/**
 * The basement behind Home's next game card, dressed for the time of year. It
 * comes in once the page is running: a saved page could be from another month,
 * and the words shouldn't wait for it. It takes no room, so nothing moves.
 */
export default function SeasonRoom() {
  const room = useSyncExternalStore(never, today, onTheServer);
  if (!room) return null;
  return (
    <span aria-hidden="true" className="season-room">
      <Picture name={room} eager className="absolute -right-[62px] -top-[34px] w-[400px] max-w-none md:-top-[60px] md:right-0 md:w-[430px]" />
    </span>
  );
}
