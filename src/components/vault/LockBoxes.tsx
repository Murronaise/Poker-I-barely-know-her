import type { ReactNode } from "react";
import css from "./lock-boxes.module.css";

export type LockBox = { id: string; label: string; value: string; /** Something in it isn't right yet. */ fix?: boolean };

/** A wall of safe boxes, two to a row. Each has a setting written on its door, and a tap opens it. */
export default function LockBoxes({ boxes, onOpen, label }: { boxes: LockBox[]; onOpen: (id: string) => void; label: string }) {
  const rows: ReactNode[] = [];
  for (let i = 0; i < boxes.length; i += 2) {
    rows.push(
      <div key={i} className={css.pair} data-one={i + 1 === boxes.length || undefined}>
        {boxes.slice(i, i + 2).map((b) => (
          <button key={b.id} type="button" onClick={() => onOpen(b.id)} className={css.box} aria-haspopup="dialog">
            <small>{b.label}</small>
            <b data-size={b.value.length > 15 ? "small" : b.value.length > 9 ? "middle" : undefined}>{b.value}</b>
            {b.fix && <i>Needs changing</i>}
          </button>
        ))}
      </div>,
    );
  }
  return (
    <div role="group" aria-label={label} className={css.wall}>
      {rows}
    </div>
  );
}
