"use client";

// The food, as what each person had (the usual way: some spend half what others do), or one bill split evenly between
// whoever ate. Either way it fills in everybody's food box on the table, and settles up the same as typing it there.

import { symbolHere } from "@/lib/groups/settings";
import { useState } from "react";
import { Check } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import Seg from "@/components/vault/Seg";
import { formatMoneyPence } from "@/lib/money";
import { penceFromText } from "@/lib/side-pots";
import { splitBill } from "@/lib/table-tools";
import { PILL, PILL_OFF, PILL_ON } from "./cardSheet";
import ToolSheet, { DO_IT } from "./ToolSheet";

type Props = {
  players: { name: string; avatar_url?: string; foodSpend: number }[];
  /** Everybody's new food total, in pounds. */
  onSplit: (food: Record<string, number>, message: string) => void;
  onClose: () => void;
};

export default function FoodSplitSheet({ onClose, ...rest }: Props) {
  const [way, setWay] = useState<"own" | "even">("own");
  return (
    <ToolSheet title="Split the food" onClose={onClose}>
      <Seg label="How to split it" options={[{ key: "own", label: "What each had" }, { key: "even", label: "Split evenly" }]} value={way} onChange={setWay} className="mb-4" />
      {/* Both stay put, so changing your mind doesn't lose what's typed. */}
      <div hidden={way !== "own"}><WhatEachHad {...rest} /></div>
      <div hidden={way !== "even"}><SplitEvenly {...rest} /></div>
    </ToolSheet>
  );
}

function WhatEachHad({ players, onSplit }: Omit<Props, "onClose">) {
  // Only what's been typed here. Everybody else shows what's already down for them.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const rows = players.map((p) => {
    const text = typed[p.name] ?? (p.foodSpend > 0 ? (Number.isInteger(p.foodSpend) ? String(p.foodSpend) : p.foodSpend.toFixed(2)) : "");
    const pence = text.trim() === "" ? 0 : penceFromText(text);
    return { ...p, text, pence, wrong: pence === null || pence < 0 };
  });
  const wrong = rows.find((r) => r.wrong);
  const total = rows.reduce((sum, r) => sum + (r.wrong ? 0 : (r.pence ?? 0)), 0);
  const ate = rows.filter((r) => !r.wrong && r.pence).length;
  const changed = rows.some((r) => !r.wrong && r.pence !== Math.round(r.foodSpend * 100));
  const done = () => {
    if (wrong || !changed) return;
    // Only the ones that changed, so an amount that came in from elsewhere meanwhile isn't written over.
    const food = Object.fromEntries(rows.filter((r) => r.pence !== Math.round(r.foodSpend * 100)).map((r) => [r.name, r.pence! / 100]));
    onSplit(food, total ? `${formatMoneyPence(total)} of food down for ${ate}.` : "No food down tonight.");
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); done(); }}>
      <p className="text-[15px] text-[#C9C4B8]">Type what each person spent. Leave it empty if they didn&apos;t eat.</p>
      <ul className="mt-2">
        {rows.map((r) => (
          <li key={r.name} className="border-b border-white/10">
            <label className="flex min-h-14 items-center gap-3 py-1">
              <PlayerAvatar name={r.name} avatarUrl={r.avatar_url} size={36} className="shrink-0 rounded-full" />
              <span className="min-w-0 flex-1 truncate text-[17px] font-bold">{r.name}</span>
              <span className="relative shrink-0">
                <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] font-bold text-white/60">{symbolHere()}</span>
                <input
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="next"
                  autoComplete="off"
                  aria-label={`${r.name}'s food`}
                  aria-invalid={r.wrong}
                  value={r.text}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    // On to the next person. After the last, the keyboard goes away.
                    e.preventDefault();
                    const all = [...e.currentTarget.form!.querySelectorAll("input")];
                    const next = all[all.indexOf(e.currentTarget) + 1];
                    if (next) next.focus();
                    else e.currentTarget.blur();
                  }}
                  onChange={(e) => setTyped((t) => ({ ...t, [r.name]: e.target.value }))}
                  className={`h-12 w-28 rounded-xl border bg-black/55 pl-8 pr-3 text-right text-[18px] font-bold tabular-nums focus:outline-none focus:ring-1 ${
                    r.wrong ? "border-red-500/70 text-red-400 focus:ring-red-500" : "border-white/20 focus:border-[#7DFF62] focus:ring-[#7DFF62]"
                  }`}
                />
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p role="status" className="mt-4 min-h-[3.25rem] text-center">
        <span className="block text-2xl font-bold tabular-nums text-[#7DFF62]">{formatMoneyPence(total)} in all</span>
        <span className="text-sm text-white/70">{wrong ? `${wrong.name}'s doesn't look like an amount.` : ate ? `For ${ate} of ${rows.length}. Check it against the bill.` : "Nobody's food is down yet."}</span>
      </p>
      <button type="submit" disabled={!!wrong || !changed} className={`${DO_IT} mt-2`}>Put it on the table</button>
    </form>
  );
}

function SplitEvenly({ players, onSplit }: Omit<Props, "onClose">) {
  const [text, setText] = useState("");
  const [out, setOut] = useState<string[]>([]);
  const already = players.reduce((sum, p) => sum + Math.round(p.foodSpend * 100), 0);
  const [picked, setReplace] = useState<boolean | null>(null);
  // The same for everybody means this bill's already been split, so a new one is most likely a correction.
  const down = players.map((p) => Math.round(p.foodSpend * 100)).filter((p) => p > 0);
  const replace = picked ?? (down.length > 1 && Math.max(...down) - Math.min(...down) <= 1);
  const bill = penceFromText(text);
  const wrong = text !== "" && bill === null;
  const eaters = players.filter((p) => !out.includes(p.name));
  const shares = bill ? splitBill(bill, eaters.length) : [];
  const low = shares.at(-1) ?? 0;
  const odd = shares.filter((s) => s > low).length;
  const ready = !!bill && eaters.length > 0;

  const done = () => {
    if (!ready) return;
    const share = new Map(eaters.map((p, i) => [p.name, shares[i]]));
    onSplit(
      Object.fromEntries(
        players.map((p) => [p.name, ((replace ? 0 : Math.round(p.foodSpend * 100)) + (share.get(p.name) ?? 0)) / 100]),
      ),
      `${formatMoneyPence(bill)} of food split between ${eaters.length}.`,
    );
  };

  return (
    <>
      <label className="block text-sm font-bold text-white/75" htmlFor="food-bill">What did it all come to?</label>
      <div className="relative mt-1.5">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-bold text-white/60">{symbolHere()}</span>
        <input
          id="food-bill"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder="0"
          aria-invalid={wrong}
          onChange={(e) => setText(e.target.value)}
          className={`h-16 w-full rounded-2xl border bg-black/55 pl-11 pr-4 text-3xl font-bold tabular-nums focus:outline-none focus:ring-1 ${
            wrong ? "border-red-500/70 text-red-400 focus:ring-red-500" : "border-white/10 focus:border-[#7DFF62] focus:ring-[#7DFF62]"
          }`}
        />
      </div>

      <h3 className="mt-4 text-sm font-bold text-white/75">Who ate?</h3>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        {players.map((p) => {
          const on = !out.includes(p.name);
          return (
            <button
              key={p.name}
              type="button"
              aria-pressed={on}
              onClick={() => setOut((o) => (on ? [...o, p.name] : o.filter((n) => n !== p.name)))}
              className={`${PILL} min-h-12 min-w-0 ${on ? PILL_ON : `${PILL_OFF} opacity-70`}`}
            >
              <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={28} className="shrink-0 rounded-full" />
              <span className={`min-w-0 flex-1 truncate text-left ${p.name.length > 9 ? "text-[13px] tracking-tight" : "text-[15px]"}`}>{p.name}</span>
              {on && <Check size={16} className="shrink-0" />}
            </button>
          );
        })}
      </div>

      {already > 0 && (
        <div className="mt-4">
          <p className="text-sm text-white/75">There&apos;s already {formatMoneyPence(already)} of food down tonight.</p>
          <div role="group" aria-label="What to do with the food already down" className="mt-1.5 grid grid-cols-2 gap-1.5">
            {[false, true].map((r) => (
              <button key={String(r)} type="button" aria-pressed={replace === r} onClick={() => setReplace(r)} className={`${PILL} min-h-11 justify-center ${replace === r ? PILL_ON : PILL_OFF}`}>
                {r ? "Replace it" : "Add to it"}
              </button>
            ))}
          </div>
        </div>
      )}

      <p role="status" className="mt-4 min-h-[3.25rem] text-center">
        {ready ? (
          <>
            <span className="block text-2xl font-bold tabular-nums text-[#7DFF62]">{formatMoneyPence(low)} each</span>
            <span className="text-sm text-white/70">
              {odd > 0 ? `The first ${odd === 1 ? "one pays" : `${odd} pay`} a penny more, so it comes out right.` : `Between ${eaters.length}.`}
              {already > 0 && ` That makes ${formatMoneyPence(bill + (replace ? 0 : already))} of food tonight.`}
            </span>
          </>
        ) : (
          <span className="text-sm text-white/70">
            {wrong ? "That doesn't look like an amount." : eaters.length === 0 ? "Somebody must have eaten it." : "Type the bill, and it's shared out evenly."}
          </span>
        )}
      </p>
      <button type="button" disabled={!ready} onClick={done} className={`${DO_IT} mt-2`}>Put it on the table</button>
    </>
  );
}
