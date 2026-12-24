"use client";

import type { ReactNode } from "react";
import { settingsAre, SettingsContext, settingsHandedDown, type GroupSettings as Settings } from "./settings";

/** Hands a group's settings to everything inside: `code` is null for Toby's group, or "this page" on a TV. */
export function GroupSettings({ code, settings, children }: { code: string | null | "this page"; settings: Settings; children?: ReactNode }) {
  if (typeof window !== "undefined") settingsAre(code, settings);
  else settingsHandedDown();
  const Context = SettingsContext!;
  return <Context.Provider value={settings}>{children}</Context.Provider>;
}
