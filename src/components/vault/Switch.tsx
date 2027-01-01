import type { ReactNode } from "react";
import { ROW, RowWords } from "./Row";

/** The switch itself, for a row that's already a button. It slides and fills in, so it never comes down to a colour. */
export function SwitchFace({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={`relative h-8 w-[58px] shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-[#1C7D10] shadow-[inset_0_0_0_2px_#7DFF62]" : "bg-[#070909] shadow-[inset_0_0_0_2px_#59636B]"}`}>
      <span className={`absolute left-1 top-1 size-6 rounded-full transition-transform duration-200 ${on ? "translate-x-[26px] bg-[#F4FFF0]" : "bg-[#C9C4B8]"}`} />
    </span>
  );
}

/** A row you turn on and off. */
export default function Switch({ on, title, detail, disabled, onToggle, id }: { on: boolean; title: ReactNode; detail?: ReactNode; disabled?: boolean; onToggle: () => void; id?: string }) {
  return (
    <button type="button" role="switch" id={id} aria-checked={on} disabled={disabled} onClick={onToggle} className={`${ROW} disabled:cursor-wait`}>
      <RowWords title={title} detail={detail} />
      <SwitchFace on={on} />
    </button>
  );
}
