import type { CSSProperties } from "react";
import Picture from "./Picture";

/** As tall as a stack may get, in chips. */
const TALLEST = 10;

/**
 * Seven stacks of chips, Monday to Sunday, each as tall as the nights played
 * on that day. The usual night is lit and the rest are dimmed. It sits in a
 * tile's corner, so it's decoration: the words say which day and how many.
 */
export default function ChipRack({ nights, lit }: { nights: number[]; lit: number }) {
  const most = Math.max(1, ...nights);
  // A few nights would make a row of single chips, so each counts for several;
  // a lot of nights are shrunk to fit. Either way the heights stay in proportion.
  const chipsPerNight = most <= TALLEST ? Math.floor(TALLEST / most) : TALLEST / most;

  return (
    <span className="chip-rack">
      {nights.map((count, day) => {
        const chips = count === 0 ? 0 : Math.max(1, Math.round(count * chipsPerNight));
        return (
          <span key={day} className="chip-rack-stack" data-lit={day === lit || undefined} style={{ "--day": day } as CSSProperties}>
            {Array.from({ length: chips }, (_, chip) => (
              <span key={chip} style={{ "--chip": chip } as CSSProperties}>
                <Picture name="chip" eager />
              </span>
            ))}
          </span>
        );
      })}
    </span>
  );
}
