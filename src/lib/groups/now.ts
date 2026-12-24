// The group a server action is working on, so that the money and names in what
// it writes are that group's. requireMember() starts it; anything with nobody
// logged in (a timer, a calendar) wraps its work in withGroup().
//
// SERVER ONLY.

import { AsyncLocalStorage } from "node:async_hooks";
import type { GroupSettings } from "./settings";
import { loadGroupSettings } from "./settings-db";

type Holder = { settings?: GroupSettings };
type Kept = { __groupNow?: AsyncLocalStorage<Holder>; __groupSettingsNow?: () => GroupSettings | undefined };
const kept = globalThis as Kept;
const store = (kept.__groupNow ??= new AsyncLocalStorage<Holder>());
kept.__groupSettingsNow = () => store.getStore()?.settings;

/**
 * For the rest of this request. Must be called before the first `await` of
 * whatever calls it, or it's forgotten when that's done; fill it in later.
 */
export function startGroup(): Holder {
  const holder: Holder = {};
  store.enterWith(holder);
  return holder;
}

export async function withGroup<T>(groupId: string, work: () => Promise<T>): Promise<T> {
  const settings = await loadGroupSettings(groupId);
  return store.run({ settings }, work);
}
