"use client";

import Link from "@/lib/groups/nav";
import type { ReactNode } from "react";
import { BookOpen, Coins, Repeat, Spade, type LucideIcon } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { SpectatorPlayer } from "@/lib/live-spectator";
import { formatMoney } from "@/lib/money";

const TOOL =
  "flex min-h-12 items-center gap-2 rounded-xl border px-3 text-left text-sm font-bold leading-tight transition-colors active:translate-y-px";
const PLAIN = "border-white/10 bg-black/40 text-white/85 hover:border-white/25 hover:text-white";

function ToolButton({ icon: Icon, onClick, children }: { icon: LucideIcon; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`${TOOL} border-[#7DFF62]/35 bg-[#0b2411]/80 text-[#7DFF62] hover:border-[#7DFF62]/60`}>
      <Icon size={17} aria-hidden="true" className="shrink-0" /> {children}
    </button>
  );
}

/** How your own night's going, in a line. */
function standing(p: SpectatorPlayer, forPoints: boolean): { headline: string; detail: string } {
  if (forPoints) {
    const stacks = `${p.rebuys + 1} ${p.rebuys === 0 ? "stack" : "stacks"}`;
    return p.status === "in" ? { headline: "You're still in", detail: stacks } : { headline: "You're out", detail: stacks };
  }
  const paid = `${formatMoney(p.buyIn, { short: true })} in`;
  if (p.status === "cashed-out") {
    return {
      headline: `You finished ${formatMoney((p.cashOut ?? 0) - p.buyIn, { signed: true })}`,
      detail: `${paid}, ${formatMoney(p.cashOut ?? 0)} out`,
    };
  }
  const rebuys = p.rebuys === 0 ? "no rebuys" : p.rebuys === 1 ? "1 rebuy" : `${p.rebuys} rebuys`;
  return { headline: p.status === "in" ? "You're in" : "You're bust", detail: `${paid}, ${rebuys}` };
}

/** Your own seat on the watch page, with everything you can do from your phone. */
export default function MySeat({
  player,
  loading,
  forPoints,
  onRebuy,
  onCount,
  onHandHelper,
}: {
  /** Null when you're not at this table. */
  player: SpectatorPlayer | null;
  /** Still finding out who's looking. Holds the space so nothing jumps. */
  loading: boolean;
  forPoints: boolean;
  /** Left out when there's nothing to ask for. */
  onRebuy?: () => void;
  onCount: () => void;
  onHandHelper: () => void;
}) {
  const words = player && standing(player, forPoints);
  const seated = !!player || loading;
  return (
    <section aria-label="Your seat" className="rounded-2xl border border-white/10 bg-white/5 p-3">
      {seated && (
        <div className="mb-3 flex min-h-[52px] items-center gap-3">
          {player && words && (
            <>
              <PlayerAvatar
                name={player.name}
                avatarUrl={player.avatarUrl}
                size={52}
                className={`shrink-0 rounded-full border border-white/10 ring-2 ${player.status === "in" ? "ring-[#7DFF62]/60" : "ring-white/15"}`}
              />
              <div className="min-w-0">
                <p className="text-xl font-black leading-tight tracking-tight tabular-nums">{words.headline}</p>
                <p className="text-sm leading-snug tabular-nums text-white/70">{words.detail}</p>
              </div>
            </>
          )}
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        {seated && !forPoints && (loading || onRebuy) && (
          <ToolButton icon={Repeat} onClick={() => onRebuy?.()}>
            Ask for a rebuy
          </ToolButton>
        )}
        {seated && !forPoints && (
          <ToolButton icon={Coins} onClick={onCount}>
            Count my chips
          </ToolButton>
        )}
        <button type="button" onClick={onHandHelper} className={`${TOOL} ${PLAIN}`}>
          <Spade size={17} aria-hidden="true" className="shrink-0 text-[#7DFF62]" /> Hand helper
        </button>
        <Link href="/how-it-works#omaha-rules" className={`${TOOL} ${PLAIN}`}>
          <BookOpen size={17} aria-hidden="true" className="shrink-0 text-cyan-300" /> Omaha rules
        </Link>
      </div>
    </section>
  );
}
