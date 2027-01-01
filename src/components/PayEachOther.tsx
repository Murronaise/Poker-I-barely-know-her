"use client";

// For the host: the fewest payments that square a night if people pay each other,
// not the host. Only a list to pass on. The app's own record still has everything
// going through the host, so it says how to tick the night off afterwards.

import { useState } from "react";
import { ChevronDown, Shuffle, Share2 } from "@/components/icons";
import { toast } from "sonner";
import { ROW, RowWords } from "@/components/vault/Row";
import PlayerAvatar from "@/components/PlayerAvatar";
import { fewestPayments, unpaidBalances } from "@/lib/direct-payments";
import { formatMoneyPence } from "@/lib/money";

type Owed = { name: string; pence: number };

export default function PayEachOther({ host, night, owing, owed, avatarMap }: { host: string; night: string; owing: Owed[]; owed: Owed[]; avatarMap: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  // Nobody to pay but the host: it's the same either way.
  if (owing.length === 0 || owed.length === 0) return null;
  const payments = fewestPayments(unpaidBalances(host, owing, owed));
  if (!payments) return null;
  const now = owing.length + owed.length;

  const share = async () => {
    const text = [`Paying up for ${night}:`, ...payments.map((p) => `${p.from} pays ${p.to} ${formatMoneyPence(p.pence)}`)].join("\n");
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success("Copied. Paste it into your group chat.");
      }
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") toast.error("Couldn't share that. Try again.");
    }
  };

  return (
    <section className="mt-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={ROW}>
        <Shuffle size={27} aria-hidden />
        <RowWords title="Pay each other instead" detail={payments.length < now ? `${payments.length} payment${payments.length === 1 ? "" : "s"}, not ${now}` : "Without it all going through you"} />
        <ChevronDown size={20} aria-hidden className={`shrink-0 text-white/60 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="pb-2">
          <ul className="divide-y divide-white/[0.08]">
            {payments.map((p) => (
              <li key={`${p.from}-${p.to}`} className="flex min-h-14 items-center gap-3 py-2">
                <span className="flex shrink-0 -space-x-2.5">
                  <PlayerAvatar name={p.from} avatarUrl={avatarMap[p.from]} size={32} className="rounded-full" />
                  <PlayerAvatar name={p.to} avatarUrl={avatarMap[p.to]} size={32} className="rounded-full" />
                </span>
                <span className="min-w-0 flex-1 text-[16px] leading-snug text-[#C9C4B8] [overflow-wrap:anywhere]">
                  <b className="text-white">{p.from}</b> pays <b className="text-white">{p.to}</b>
                </span>
                <span className="shrink-0 text-[17px] font-bold text-white">{formatMoneyPence(p.pence)}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => void share()}
            className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-[#7DFF62] px-4 text-[17px] font-bold text-[#7DFF62]"
          >
            <Share2 size={18} aria-hidden /> Send to the group
          </button>
          <p className="mt-2.5 text-[14.5px] font-medium leading-snug text-[#C9C4B8]">Players still see that they owe you until you mark the night as settled, with the ticks above.</p>
        </div>
      )}
    </section>
  );
}
