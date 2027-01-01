// The row of faces, shared by Home's next-game card and the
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
          className="rounded-full border-2 border-[#070909]"
        />
      ))}
      {overflow > 0 && (
        <span className="size-[26px] rounded-full bg-[#1d222c] border-2 border-[#070909] flex items-center justify-center text-xs tracking-tight font-bold text-white/70">
          +{overflow}
        </span>
      )}
    </span>
  );
}

export const nightPart = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-GB", options);
