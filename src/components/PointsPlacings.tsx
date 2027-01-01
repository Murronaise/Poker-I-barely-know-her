// Who came where on a points night: chips, and the points it earned them.
// Used on the host's results screen and on the night's own page.

import PlayerAvatar from "@/components/PlayerAvatar";
import { chipCount, type PointsPlacing } from "@/lib/points-night";

export default function PointsPlacings({ rows, faces }: { rows: readonly PointsPlacing[]; faces: Readonly<Record<string, string | undefined>> }) {
  return (
    <ol>
      {rows.map((r) => (
        <li key={r.name} className="flex min-h-[66px] items-center gap-3 border-b border-white/[0.08] py-2">
          <span className="w-5 shrink-0 text-[15px] font-semibold text-[#C9C4B8]">{r.place}</span>
          <PlayerAvatar name={r.name} avatarUrl={faces[r.name]} size={44} festiveHat="none" className="rounded-full" />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-[17px] font-bold leading-tight text-white">{r.name}</b>
            <span className="block text-[14.5px] font-medium leading-snug text-[#C9C4B8]">
              {r.chips > 0 ? `${chipCount(r.chips)} chips` : r.out ? "Out" : "No chips left"}
              {r.stacks > 1 && ` from ${r.stacks} stacks`}
            </span>
          </span>
          {r.points === null ? (
            <span className="shrink-0 text-[15px] font-semibold text-[#C9C4B8]">Guest</span>
          ) : (
            <b className="shrink-0 text-[19px] font-bold text-white">
              {r.points} {r.points === 1 ? "pt" : "pts"}
            </b>
          )}
        </li>
      ))}
    </ol>
  );
}
