// Who came where on a points night: chips, and the points it earned them.
// Used on the host's results screen and on the night's own page.

import PlayerAvatar from "@/components/PlayerAvatar";
import { chipCount, type PointsPlacing } from "@/lib/points-night";

const MEDAL: Record<number, string> = { 1: "text-yellow-300", 2: "text-slate-200", 3: "text-amber-500" };

export default function PointsPlacings({ rows, faces }: { rows: readonly PointsPlacing[]; faces: Readonly<Record<string, string | undefined>> }) {
  return (
    <ol className="grid gap-2">
      {rows.map((r) => (
        <li
          key={r.name}
          className={`flex min-h-[3.75rem] items-center gap-3 rounded-2xl border px-3 py-2 ${
            r.place === 1 ? "border-[#a78bfa]/60 bg-[linear-gradient(110deg,rgba(167,139,250,0.24),rgba(167,139,250,0.05))]" : "border-white/10 bg-white/5"
          }`}
        >
          <span className={`w-6 shrink-0 text-center text-xl font-black tabular-nums ${MEDAL[r.place] ?? "text-white/60"}`}>{r.place}</span>
          <PlayerAvatar name={r.name} avatarUrl={faces[r.name]} size={40} />
          <span className="min-w-0 flex-1">
            <b className="block truncate text-base font-bold leading-tight">{r.name}</b>
            <span className="block text-sm text-white/70 tabular-nums">
              {r.chips > 0 ? `${chipCount(r.chips)} chips` : r.out ? "Out" : "No chips left"}
              {r.stacks > 1 && ` from ${r.stacks} stacks`}
            </span>
          </span>
          <span className="shrink-0 text-lg font-black tabular-nums text-[#c4b5fd]">
            {r.points === null ? <span className="text-sm font-bold text-white/65">Guest</span> : `${r.points} ${r.points === 1 ? "pt" : "pts"}`}
          </span>
        </li>
      ))}
    </ol>
  );
}
