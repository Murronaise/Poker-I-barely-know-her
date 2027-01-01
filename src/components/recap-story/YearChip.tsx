import type { CSSProperties } from "react";
import { Picture, type Photos } from "./slides";
import css from "./chip.module.css";

/** The edge of a poker chip. */
export function ChipRing({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <circle cx="100" cy="100" r="99" fill="var(--k)" />
      <circle cx="100" cy="100" r="85" fill="none" stroke="var(--bg)" strokeWidth="25" pathLength="24" strokeDasharray="1 1" />
    </svg>
  );
}

/** The year (or a quarter of it) on a big chip, with up to twelve faces round the edge. */
export default function YearChip({ words, names, photos }: { words: string; names: readonly string[]; photos: Photos }) {
  const round = names.slice(0, 12);
  return (
    <div className={css.chip} data-many={round.length > 9 || undefined} style={{ "--bg": "#0e7a41", "--k": "#c9ffb0", "--in": "#07451f", "--rim": "#0a5c31" } as CSSProperties}>
      <ChipRing className={css.ring} />
      {round.map((name, i) => {
        const turn = (i / round.length) * 2 * Math.PI - Math.PI / 2;
        return (
          <span key={name} className={css.face} style={{ "--i": i, left: `${(50 + Math.cos(turn) * 41).toFixed(2)}%`, top: `${(50 + Math.sin(turn) * 41).toFixed(2)}%` } as CSSProperties}>
            <Picture name={name} photos={photos} width={256} />
          </span>
        );
      })}
      <b className={css.year} aria-hidden="true">
        {words}
      </b>
    </div>
  );
}
