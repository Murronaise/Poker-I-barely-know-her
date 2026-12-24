"use client";

// The card at the top is the group's usual night, and changes as you tap.
// Nothing's saved until "Save changes", which only shows once there's something
// to save, and then only what's changed is sent.

import { useId, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { AutoConfirmSettings } from "@/lib/auto-confirm-settings";
import { clearGameStoreCache } from "@/lib/game-store";
import { askSite } from "@/lib/groups/ask-site";
import Link, { useRouter } from "@/lib/groups/nav";
import { checkChange, CURRENCIES, GROUP_NAME_MAX, HOLIDAYS, VENUE_MAX, type CurrencyCode, type HolidayPlace, type SettingsChange, type Weeks } from "@/lib/groups/settings";
import { plainError } from "@/lib/plain-error";

type Now = Required<SettingsChange>;
type Member = { id: string; name: string; avatarUrl?: string };
/** Money's kept as it's typed until it's saved. */
type Draft = Omit<Now, "buyIn" | "smallBlind" | "bigBlind"> & { buyIn: string; smallBlind: string; bigBlind: string };

const DAYS: [number, string, string][] = [
  [1, "Mon", "Mondays"], [2, "Tue", "Tuesdays"], [3, "Wed", "Wednesdays"], [4, "Thu", "Thursdays"],
  [5, "Fri", "Fridays"], [6, "Sat", "Saturdays"], [0, "Sun", "Sundays"],
];
const DOLLARS = (Object.keys(CURRENCIES) as CurrencyCode[]).filter((c) => CURRENCIES[c].symbol === "$");
const KINDS: [CurrencyCode, string][] = [["GBP", "Pounds"], ["EUR", "Euros"], ["USD", "Dollars"], ["ZAR", "Rand"], ["INR", "Rupees"]];

const typed = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const number = (s: string) => (s.trim() ? Number(s.trim().replace(",", ".")) : NaN);
const draftOf = (n: Now): Draft => ({ ...n, buyIn: typed(n.buyIn), smallBlind: typed(n.smallBlind), bigBlind: typed(n.bigBlind) });

/** Only what's different. The two blinds go together, and so do the two people. */
function changesFrom(now: Now, d: Draft): SettingsChange {
  const next: Now = { ...d, name: d.name.trim(), venue: d.venue.trim(), buyIn: number(d.buyIn), smallBlind: number(d.smallBlind), bigBlind: number(d.bigBlind) };
  const out: SettingsChange = {};
  const put = <K extends keyof Now>(...keys: K[]) => {
    if (keys.some((k) => String(next[k]) !== String(now[k]))) for (const k of keys) out[k] = next[k];
  };
  put("name"); put("venue"); put("banker", "foodPayer"); put("currency"); put("buyIn"); put("smallBlind", "bigBlind");
  put("days"); put("weeks"); put("holidays"); put("open");
  return out;
}

const PICKED = "border-[#39FF14]/70 bg-[#39FF14]/15 text-[#39FF14] shadow-[0_0_16px_rgba(57,255,20,0.2)]";
const NOT_PICKED = "border-white/15 bg-black/30 text-white/75 hover:border-white/40 hover:text-white";
const BOX = "w-full min-h-12 rounded-xl border border-white/15 bg-black/35 px-3.5 text-base font-bold text-white transition-colors focus:border-cyan-400/70 focus:outline-none";

function Part({ title, dot, children }: { title: string; dot: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-2.5 flex items-center gap-2.5 text-lg font-black tracking-tight">
        <span aria-hidden="true" className={`size-2 rounded-full bg-current shadow-[0_0_12px_currentColor] ${dot}`} />
        {title}
      </h2>
      <div className="divide-y divide-white/[0.08] rounded-2xl border border-white/10 bg-white/5 px-4">{children}</div>
    </section>
  );
}

function Question({ title, why, children }: { title: string; why?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="py-4">
      <h3 id={id} className="text-base font-black">{title}</h3>
      {why && <p className="mt-0.5 text-[15px] leading-snug text-white/65">{why}</p>}
      <div className="mt-3">{children(id)}</div>
    </div>
  );
}

function Pick({ on, pick, className = "", children, label }: { on: boolean; pick: () => void; className?: string; children: ReactNode; label?: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={label} onClick={pick} className={`min-h-11 rounded-xl border font-bold transition-[color,background-color,border-color,box-shadow] ${on ? PICKED : NOT_PICKED} ${className}`}>
      {children}
    </button>
  );
}

function People({ members, picked, pick, labelledBy }: { members: Member[]; picked: string; pick: (id: string) => void; labelledBy: string }) {
  // Whoever it was to begin with comes first, and nobody moves while you're tapping.
  const [first] = useState(picked);
  const inOrder = [...members].sort((a, b) => Number(b.id === first) - Number(a.id === first));
  return (
    <div role="group" aria-labelledby={labelledBy} className="-mx-4 flex gap-1 overflow-x-auto px-3 pb-1 pt-3 [scrollbar-width:none]">
      {inOrder.map((m) => {
        const on = m.id === picked;
        return (
          <button key={m.id} type="button" aria-label={m.name} aria-pressed={on} onClick={() => pick(m.id)} className="w-[4.75rem] shrink-0 rounded-xl py-1 text-center">
            <span className={`mx-auto block size-14 rounded-full border-2 transition-[border-color,box-shadow] ${on ? "border-[#39FF14] shadow-[0_0_18px_rgba(57,255,20,0.4)]" : "border-white/20"}`}>
              <PlayerAvatar name={m.name} avatarUrl={m.avatarUrl} size={52} className="rounded-full" />
            </span>
            <span className={`mt-1.5 block truncate text-sm font-bold ${on ? "text-[#39FF14]" : "text-white/70"}`}>{m.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Words on the card. They light up for a moment when they change. */
function Words({ children }: { children: string }) {
  return (
    <AnimatePresence initial={false}>
      <motion.span key={children} initial={{ color: "#39FF14" }} animate={{ color: "#f0fff4" }} transition={{ duration: 0.7 }}>{children}</motion.span>
    </AnimatePresence>
  );
}

export default function GroupSettingsForm({ now, members, lockIn, canOpen }: { now: Now; members: Member[]; lockIn: AutoConfirmSettings; canOpen: boolean }) {
  const router = useRouter();
  const [kept, setKept] = useState(now);
  const [d, setD] = useState(() => draftOf(now));
  const [saving, setSaving] = useState(false);
  const set = (change: Partial<Draft>) => setD((was) => ({ ...was, ...change }));

  const changes = changesFrom(kept, d);
  const changed = Object.keys(changes).length > 0;
  // An emptied box isn't sent as a change to nothing, it's a mistake.
  const wrong = !d.venue.trim() ? "Type where you play." : checkChange(changes).wrong;
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "";
  const symbol = CURRENCIES[d.currency].symbol;

  const cash = (s: string) => {
    const n = number(s);
    if (!Number.isFinite(n)) return "?";
    return d.currency === "GBP" && n > 0 && n < 1 ? `${Math.round(n * 100)}p` : `${symbol}${typed(n)}`;
  };
  const days = DAYS.filter(([n]) => d.days.includes(n)).map(([, , name]) => name);
  const when = days.length === 7 ? "Any day" : days.length > 1 ? `${days.slice(0, -1).join(", ")} and ${days.at(-1)}` : days[0];

  const save = async () => {
    if (saving || !changed) return;
    if (wrong) return void toast.error(wrong);
    if (changes.banker && changes.banker !== kept.banker) {
      const sure = await askToConfirm({
        title: `${nameOf(d.banker)} holds the money from now on?`,
        body: `Nights so far stay as they are: anything unpaid is still settled with ${nameOf(kept.banker)}.`,
        confirmLabel: "Yes, save it",
        cancelLabel: "Not yet",
      });
      if (!sure) return;
    }
    setSaving(true);
    try {
      const res = await askSite("/api/admin/group-settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(changes) });
      const answer = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !answer?.ok) throw new Error(answer?.error ?? "Couldn't save.");
      const next = { ...kept, ...changes };
      setKept(next);
      setD(draftOf(next));
      clearGameStoreCache();
      toast.success("Saved");
      router.refresh();
    } catch (err) {
      toast.error(plainError(err, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="relative mt-5 overflow-hidden rounded-[1.35rem] border border-[#39FF14]/40 bg-[radial-gradient(circle_at_80%_0,#1f7a4a,#0b3d25_58%,#07281a)] p-5 shadow-[0_14px_40px_rgba(0,0,0,0.6),inset_0_0_0_5px_#07281a,inset_0_0_0_6px_rgba(217,180,91,0.5)]">
        <span aria-hidden="true" className="absolute -bottom-16 -right-2 select-none text-[12rem] leading-none text-black/20">♠</span>
        <div className="relative">
          <p className="break-words text-2xl font-black leading-tight tracking-tight"><Words>{d.name.trim() || "Your group"}</Words></p>
          <p className="mt-1 text-base font-bold leading-snug"><Words>{`${when}, ${d.weeks === "every" ? "every week" : "first and last weekend"}`}</Words></p>
          <p className="break-words text-base font-bold leading-snug"><Words>{d.venue.trim() || "Your place"}</Words></p>
          <dl className="mt-4 grid grid-cols-[auto_auto_minmax(0,1fr)] gap-2">
            {[["Buy-in", cash(d.buyIn)], ["Blinds", `${cash(d.smallBlind)} / ${cash(d.bigBlind)}`], ["Pay", nameOf(d.banker)]].map(([label, value]) => (
              <div key={label} className="min-w-0 rounded-xl bg-black/30 px-2.5 py-2">
                <dt className="whitespace-nowrap text-sm text-[#bfe6cd]">{label}</dt>
                <dd className="truncate text-base font-black tabular-nums"><Words>{value}</Words></dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <Part title="The group" dot="text-cyan-400">
        <Question title="What's it called?" why="Everyone in it sees this.">
          {(id) => <input aria-labelledby={id} value={d.name} maxLength={GROUP_NAME_MAX} onChange={(e) => set({ name: e.target.value })} className={BOX} />}
        </Question>
        <Question title="Where do you play?" why="New nights start with this place filled in.">
          {(id) => <input aria-labelledby={id} value={d.venue} maxLength={VENUE_MAX} onChange={(e) => set({ venue: e.target.value })} className={BOX} />}
        </Question>
      </Part>

      <Part title="Money" dot="text-[#39FF14]">
        <Question title="Who holds the money?" why="Losers pay them and they pay the winners. Nights so far stay with whoever held it then.">
          {(id) => <People labelledBy={id} members={members} picked={d.banker} pick={(banker) => set({ banker })} />}
        </Question>
        <Question title="Who pays for the food?" why="They get everyone's share back. On a night they're not there, it goes to whoever holds the money.">
          {(id) => <People labelledBy={id} members={members} picked={d.foodPayer} pick={(foodPayer) => set({ foodPayer })} />}
        </Question>
        <Question title="What do you play in?" why="Changes the sign everywhere. It doesn't convert amounts.">
          {(id) => (
            <>
              <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
                {KINDS.map(([code, name]) => {
                  const on = CURRENCIES[code].symbol === symbol;
                  return (
                    <Pick key={code} on={on} pick={() => !on && set({ currency: code })} className="px-3.5">
                      <span className="mr-1.5 text-lg font-black">{CURRENCIES[code].symbol}</span>{name}
                    </Pick>
                  );
                })}
              </div>
              {symbol === "$" && (
                <div role="group" aria-label="Which dollars?" className="mt-3 grid grid-cols-2 gap-2">
                  {DOLLARS.map((code) => (
                    <Pick key={code} on={d.currency === code} pick={() => set({ currency: code })} className="px-2 text-[15px]">
                      {CURRENCIES[code].name.replace(" dollars", "")}
                    </Pick>
                  ))}
                </div>
              )}
              {d.currency !== "GBP" && <p className="mt-3 text-[15px] leading-snug text-amber-300">Monzo buttons only take pounds, so they&apos;ll be hidden. PayPal still works.</p>}
            </>
          )}
        </Question>
        <Question title="How does a night start?">
          {() => (
            <div className="grid grid-cols-3 gap-2">
              {([["buyIn", "Buy-in"], ["smallBlind", "Small blind"], ["bigBlind", "Big blind"]] as const).map(([key, label]) => (
                <label key={key} className="min-w-0 text-sm font-bold text-white/70">
                  {label}
                  <span className="relative mt-1 block">
                    <span aria-hidden="true" className="absolute inset-y-0 left-3 flex items-center text-base font-black text-[#39FF14]">{symbol}</span>
                    <input inputMode="decimal" value={d[key]} maxLength={7} onChange={(e) => set({ [key]: e.target.value })} className={`${BOX} pl-7 pr-1 tabular-nums`} />
                  </span>
                </label>
              ))}
            </div>
          )}
        </Question>
      </Part>

      <Part title="Nights" dot="text-yellow-400">
        <Question title="Which days can you play?" why="New nights go up for a vote on these. Ones already up stay up.">
          {(id) => (
            <div role="group" aria-labelledby={id} className="grid grid-cols-7 gap-1">
              {DAYS.map(([n, short, name]) => {
                const on = d.days.includes(n);
                // There's always at least one.
                const next = on ? d.days.filter((x) => x !== n) : [...d.days, n].sort();
                return <Pick key={n} on={on} label={name} pick={() => next.length > 0 && set({ days: next })} className="px-0 text-sm">{short}</Pick>;
              })}
            </div>
          )}
        </Question>
        <Question title="How often?">
          {(id) => (
            <div role="group" aria-labelledby={id} className="grid grid-cols-2 gap-2">
              {([["first-last", "First and last weekend", "of each month"], ["every", "Every week", "all year"]] as [Weeks, string, string][]).map(([weeks, title, more]) => (
                <Pick key={weeks} on={d.weeks === weeks} pick={() => set({ weeks })} className="px-3 py-2.5 text-left">
                  <span className="block leading-snug text-white">{title}</span>
                  <span className="mt-0.5 block text-sm font-medium text-white/65">{more}</span>
                </Pick>
              ))}
            </div>
          )}
        </Question>
        <Question title="Bank holidays" why="The night before one goes up for a vote too.">
          {(id) => (
            <div role="group" aria-labelledby={id} className="flex flex-wrap gap-2">
              {(Object.entries(HOLIDAYS) as [HolidayPlace, string][]).map(([place, name]) => (
                <Pick key={place} on={d.holidays === place} pick={() => set({ holidays: place })} className="px-3.5">{name}</Pick>
              ))}
            </div>
          )}
        </Question>
        <Link href="/admin/auto-confirm" className="group flex min-h-16 items-center gap-3 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-base font-black">Locking in nights</span>
            <span className="block text-[15px] text-white/65">{lockIn.quorum} people in, up to {lockIn.windowDays} {lockIn.windowDays === 1 ? "day" : "days"} ahead</span>
          </span>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-white/50 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </Part>

      {canOpen && (
        <Part title="Who can look" dot="text-pink-400">
          <div role="group" aria-label="Who can look" className="grid grid-cols-2 gap-2 py-4">
            {([[false, "Just us", "Only people in the group"], [true, "Anyone with the link", "They can look, not change anything"]] as [boolean, string, string][]).map(([open, title, more]) => (
              <Pick key={title} on={d.open === open} pick={() => set({ open })} className="px-3 py-2.5 text-left">
                <span className="block leading-snug text-white">{title}</span>
                <span className="mt-0.5 block text-sm font-medium leading-snug text-white/65">{more}</span>
              </Pick>
            ))}
          </div>
        </Part>
      )}

      {/* Room for the bar below, always, so the page doesn't jump when it comes up. */}
      <div aria-hidden="true" className="h-28" />
      <AnimatePresence>
        {(changed || saving) && (
          <motion.div
            initial={{ y: "120%" }}
            animate={{ y: 0 }}
            exit={{ y: "120%" }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))] z-[45] border-t border-[#39FF14]/25 bg-[#0b0e14]/90 px-4 py-3 backdrop-blur-xl md:bottom-0"
          >
            <div className="mx-auto max-w-xl">
              {wrong && <p role="alert" className="mb-2 text-[15px] font-bold leading-snug text-amber-300">{wrong}</p>}
              <div className="grid grid-cols-[1fr_2fr] gap-2.5">
                <button type="button" disabled={saving} onClick={() => setD(draftOf(kept))} className="min-h-12 rounded-xl border border-white/15 bg-white/5 text-base font-bold text-white/85 transition-colors hover:border-white/40 disabled:opacity-50">
                  Undo
                </button>
                <button type="button" disabled={saving || !!wrong} onClick={() => void save()} className="min-h-12 rounded-xl bg-[#39FF14] text-base font-black text-[#04140a] shadow-[0_0_24px_rgba(57,255,20,0.35)] transition-[box-shadow,opacity] hover:shadow-[0_0_30px_rgba(57,255,20,0.55)] disabled:opacity-40 disabled:shadow-none">
                  {saving ? "Saving…" : "Save changes"}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
