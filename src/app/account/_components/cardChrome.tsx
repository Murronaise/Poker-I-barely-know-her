// Small shared pieces of the forms on Me.

import { AlertTriangle, CheckCircle2, Lock } from "@/components/icons";

export const LABEL = "mb-1.5 block text-[15px] font-semibold text-white";
export const HINT = "mt-2 text-[14.5px] leading-snug text-[#C9C4B8]";
export const LOCKED_INPUT = "w-full min-h-12 truncate rounded-md border border-dashed border-[#59636B] bg-transparent pl-4 pr-24 text-[17px] font-semibold text-[#C9C4B8] cursor-not-allowed";
export const HANDLE_FIELD = "flex min-h-12 items-center rounded-md border border-[#93692F] bg-[linear-gradient(#0C0E10,#15171A)] px-4 text-[17px] shadow-[inset_0_2px_6px_#000] focus-within:border-[#E8C98F]";

/** "Locked" inside a read-only field, so it can't be mistaken for one you can change. */
export function LockedTag() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1.5 text-[14.5px] font-semibold text-[#C9C4B8]">
      <Lock size={14} />
      Locked
    </span>
  );
}

/** How saving something went. */
export function Said({ bad = false, children }: { bad?: boolean; children: React.ReactNode }) {
  const Icon = bad ? AlertTriangle : CheckCircle2;
  return (
    <p role={bad ? "alert" : "status"} className={`flex items-start gap-2 text-[15px] font-semibold leading-snug ${bad ? "text-[#FF6F61]" : "text-[#7DFF62]"}`}>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
