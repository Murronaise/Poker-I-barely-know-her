// The date stub and the row of faces, shared by Home's next-game card and the
// one people vote on (results page, Me). Purely presentational.

import PlayerAvatar from "@/components/PlayerAvatar";
import type { VoterAvatar } from "@/lib/player-avatars";

const MAX_FACES = 5;

/** Overlapping faces of the people who are in. The count beside it carries the number. */
export function VoterStack({ voters }: { voters: VoterAvatar[] }) {
  if (voters.length === 0) return null;
  const overflow = voters.length - MAX_FACES;
  return (
    <span className="flex -space-x-1.5 shrink-0" aria-hidden="true">
      {voters.slice(0, MAX_FACES).map((v) => (
        <PlayerAvatar
          key={v.userId}
          name={v.name}
          avatarUrl={v.avatarUrl}
          size={26}
          className="rounded-full border-2 border-[#0E1117]"
        />
      ))}
      {overflow > 0 && (
        <span className="size-[26px] rounded-full bg-[#1d222c] border-2 border-[#0E1117] flex items-center justify-center text-[10px] font-bold text-white/70">
          +{overflow}
        </span>
      )}
    </span>
  );
}

export const nightPart = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-GB", options);

/** A day, or the first and last of a few that are level ("25–27"). */
export function DateStub({ iso, untilIso = iso, tone }: { iso: string; untilIso?: string; tone: "green" | "cyan" }) {
  const text = tone === "green" ? "text-[#39FF14]" : "text-cyan-300";
  if (untilIso !== iso) {
    return (
      <>
        <span className="whitespace-nowrap text-[19px] font-black tracking-tight tabular-nums leading-none text-white">
          {nightPart(iso, { day: "numeric" })}–{nightPart(untilIso, { day: "numeric" })}
        </span>
        <span className={`mt-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] leading-none ${text}`}>
          {nightPart(untilIso, { month: "short" })}
        </span>
      </>
    );
  }
  return (
    <>
      <span className={`font-mono text-[11px] font-bold uppercase tracking-[0.18em] leading-none ${text}`}>
        {nightPart(iso, { weekday: "short" })}
      </span>
      <span className="my-1 text-[30px] font-black tabular-nums leading-none text-white">{nightPart(iso, { day: "numeric" })}</span>
      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] leading-none text-white/65">
        {nightPart(iso, { month: "short" })}
      </span>
    </>
  );
}
