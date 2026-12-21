// The "Personal Bests" card on the profile page — split out of
// ProfileClient.tsx. Pure relocation: same JSX, now taking the already-
// computed numbers as props instead of closing over them. Laid out as
// engraved plaques; the biggest win is the gold one.

import { type ReactNode } from "react";
import { Crown, Trophy } from "lucide-react";

type SessionDate = { date: string } | null;

type Props = {
  biggestWin: number;
  biggestWinSession: SessionDate;
  biggestLoss: number;
  biggestLossSession: SessionDate;
  longestWinStreak: number;
  longestLossStreak: number;
  firstSession: SessionDate;
  mostRecentSession: SessionDate;
  formatNet: (n: number) => string;
};

export default function PersonalBests({
  biggestWin,
  biggestWinSession,
  biggestLoss,
  biggestLossSession,
  longestWinStreak,
  longestLossStreak,
  firstSession,
  mostRecentSession,
  formatNet,
}: Props) {
  return (
    <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 md:p-5 mb-4">
      <SectionHead
        icon={<Crown size={14} className="text-yellow-400" />}
        tone="yellow"
        title="Personal Bests"
      />
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3">
        <Plaque label="Biggest win" gold>
          <p className="text-lg md:text-xl font-black text-[#39FF14] tabular-nums drop-shadow-[0_0_10px_rgba(57,255,20,0.35)]">
            {biggestWin > 0 ? formatNet(biggestWin) : "—"}
          </p>
          {biggestWinSession && biggestWin > 0 && (
            <p className="text-xs text-yellow-200/60 truncate" title={biggestWinSession.date}>
              {biggestWinSession.date}
            </p>
          )}
        </Plaque>
        <Plaque label="Biggest loss">
          <p className="text-lg md:text-xl font-black text-red-400 tabular-nums">
            {biggestLoss < 0 ? formatNet(biggestLoss) : "—"}
          </p>
          {biggestLossSession && biggestLoss < 0 && (
            <p className="text-xs text-white/60 truncate" title={biggestLossSession.date}>
              {biggestLossSession.date}
            </p>
          )}
        </Plaque>
        <Plaque label="Longest win streak">
          <p className="text-lg md:text-xl font-black text-[#39FF14] tabular-nums">
            {longestWinStreak}{" "}
            <span className="text-xs font-bold text-white/55 uppercase tracking-widest">
              session{longestWinStreak === 1 ? "" : "s"}
            </span>
          </p>
        </Plaque>
        <Plaque label="Longest losing streak">
          <p className="text-lg md:text-xl font-black text-red-400 tabular-nums">
            {longestLossStreak}{" "}
            <span className="text-xs font-bold text-white/55 uppercase tracking-widest">
              session{longestLossStreak === 1 ? "" : "s"}
            </span>
          </p>
        </Plaque>
        <Plaque label="Debut">
          <p className="text-base md:text-lg font-black text-white tabular-nums leading-tight break-words">
            {firstSession?.date ?? "—"}
          </p>
        </Plaque>
        <Plaque label="Most recent">
          <p className="text-base md:text-lg font-black text-white tabular-nums leading-tight break-words">
            {mostRecentSession?.date ?? "—"}
          </p>
        </Plaque>
      </div>
    </section>
  );
}

const SECTION_TONES = {
  yellow: "bg-yellow-400/10 border-yellow-400/30",
  green: "bg-[#39FF14]/10 border-[#39FF14]/30",
  cyan: "bg-cyan-400/10 border-cyan-400/30",
} as const;

function SectionHead({ icon, tone, title }: { icon: ReactNode; tone: keyof typeof SECTION_TONES; title: string }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <div className={`p-1.5 rounded-lg border shrink-0 ${SECTION_TONES[tone]}`}>{icon}</div>
      <h2 className="text-sm md:text-base font-black tracking-widest uppercase">{title}</h2>
      <span aria-hidden="true" className="ml-1 h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
    </div>
  );
}

/** An engraved plaque for a personal best: rivets in the corners, the
 *  label stamped across the top. `gold` marks the headline record. */
function Plaque({ label, gold = false, children }: { label: string; gold?: boolean; children: ReactNode }) {
  return (
    <div
      className={`relative rounded-xl p-[1px] ${
        gold
          ? "bg-[linear-gradient(135deg,#FDE68A,#FACC15_35%,rgba(250,204,21,0.25)_70%,#FDE68A)] shadow-[0_0_18px_rgba(250,204,21,0.2)]"
          : "bg-[linear-gradient(135deg,rgba(255,255,255,0.18),rgba(255,255,255,0.04)_50%,rgba(255,255,255,0.12))]"
      }`}
    >
      <div
        className={`relative h-full rounded-[11px] px-3 pt-2.5 pb-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),inset_0_-8px_16px_rgba(0,0,0,0.25)] ${
          gold ? "bg-[linear-gradient(160deg,#2a2410,#13120c_70%)]" : "bg-[linear-gradient(160deg,#1a1f27,#0f1218_70%)]"
        }`}
      >
        {["top-1.5 left-1.5", "top-1.5 right-1.5", "bottom-1.5 left-1.5", "bottom-1.5 right-1.5"].map((pos) => (
          <span
            key={pos}
            aria-hidden="true"
            className={`absolute ${pos} h-1 w-1 rounded-full ${gold ? "bg-yellow-200/60" : "bg-white/20"}`}
          />
        ))}
        <p
          className={`flex items-center gap-1 text-xs font-bold tracking-widest uppercase pb-1 mb-1.5 border-b ${
            gold ? "text-yellow-300 border-yellow-400/25" : "text-white/55 border-white/10"
          }`}
        >
          {gold && <Trophy size={11} aria-hidden="true" className="shrink-0" />}
          {label}
        </p>
        {children}
      </div>
    </div>
  );
}
