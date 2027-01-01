"use client";

// One takeaway bill, split evenly between whoever ate. It fills in everybody's
// food box on the table, and it settles up the same way as food typed in by hand.

import { symbolHere } from "@/lib/groups/settings";
import { useState } from "react";
import { Check } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoneyPence } from "@/lib/money";
import { penceFromText } from "@/lib/side-pots";
import { splitBill } from "@/lib/table-tools";
import { PILL, PILL_OFF, PILL_ON } from "./cardSheet";
import ToolSheet, { DO_IT } from "./ToolSheet";

export default function FoodSplitSheet({
  players,
  onSplit,
  onClose,
}: {
  players: { name: string; avatar_url?: string; foodSpend: number }[];
  /** Everybody's new food total, in pounds. */
  onSplit: (food: Record<string, number>, message: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [out, setOut] = useState<string[]>([]);
  const already = players.reduce((sum, p) => sum + Math.round(p.foodSpend * 100), 0);
  const [replace, setReplace] = useState(false);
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
    <ToolSheet title="Split the food" onClose={onClose}>
      <label className="block text-sm font-bold text-white/75" htmlFor="food-bill">What did it all come to?</label>
      <div className="relative mt-1.5">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-black text-white/60">{symbolHere()}</span>
        <input
          id="food-bill"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder="0"
          aria-invalid={wrong}
          onChange={(e) => setText(e.target.value)}
          className={`h-16 w-full rounded-2xl border bg-black/55 pl-11 pr-4 text-3xl font-black tabular-nums focus:outline-none focus:ring-1 ${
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
              <span className="min-w-0 flex-1 truncate text-left text-[15px]">{p.name}</span>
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
            <span className="block text-2xl font-black tabular-nums text-[#7DFF62]">{formatMoneyPence(low)} each</span>
            <span className="text-sm text-white/70">
              {odd > 0 ? `The first ${odd === 1 ? "one pays" : `${odd} pay`} a penny more, so it comes out right.` : `Between ${eaters.length}.`}
            </span>
          </>
        ) : (
          <span className="text-sm text-white/70">
            {wrong ? "That doesn't look like an amount." : eaters.length === 0 ? "Somebody must have eaten it." : "Type the bill, and it's shared out evenly."}
          </span>
        )}
      </p>
      <button type="button" disabled={!ready} onClick={done} className={`${DO_IT} mt-2`}>Put it on the table</button>
    </ToolSheet>
  );
}
