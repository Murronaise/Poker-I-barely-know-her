"use client";

import { createContext, useContext, useReducer, type Dispatch, type ReactNode } from "react";
import { nextNight, START, type Move, type Night } from "./story";

const Shared = createContext<[Night, Dispatch<Move>] | null>(null);

/** Wraps the page, so the table and "your phone" are the same game. */
export function NightProvider({ children }: { children: ReactNode }) {
  return <Shared.Provider value={useReducer(nextNight, START)}>{children}</Shared.Provider>;
}

export function useNight() {
  const shared = useContext(Shared);
  if (!shared) throw new Error("useNight needs a NightProvider around it");
  return shared;
}
