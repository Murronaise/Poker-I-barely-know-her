// The buttons, boxes to type in and pop-up sheets of "Inside the vault", as class names.

const PILL = "inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 py-2 text-center text-[17px] font-bold leading-tight transition-colors disabled:opacity-50";
/** The main thing to do here. One to a screen. */
export const GO = `${PILL} text-[#7DFF62] shadow-[inset_0_0_0_2px_#7DFF62,0_0_14px_rgba(57,255,20,0.3)] hover:bg-[#7DFF62]/10`;
export const PLAIN = `${PILL} text-white shadow-[inset_0_0_0_1.5px_#59636B] hover:bg-white/5`;
/** Takes something away. */
export const STOP = `${PILL} text-red-400 shadow-[inset_0_0_0_1.5px_rgba(255,111,97,0.7)] hover:bg-red-500/10`;
/** Words that do something. */
export const WORDS = "inline-flex min-h-11 items-center gap-2 text-left text-[15px] font-semibold text-[#7DFF62] transition-colors hover:text-white disabled:opacity-50";

/** A brass-edged plate to type on. */
export const FIELD =
  "w-full min-h-12 rounded-md border border-[#93692F] bg-[linear-gradient(#0C0E10,#15171A)] px-4 text-[17px] font-semibold text-white shadow-[inset_0_2px_6px_#000] outline-none transition-colors placeholder:font-medium placeholder:text-white/55 focus:border-[#E8C98F] disabled:opacity-60";

export const VEIL = "fixed inset-0 z-[60] flex items-end justify-center bg-black/70 sm:items-center sm:p-3";
/** Comes up from the bottom of a phone, and sits in the middle of anything bigger. */
export const SHEET =
  "relative w-full overflow-y-auto rounded-t-[20px] bg-[linear-gradient(#15171A,#070909_120px)] px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-5 text-white shadow-[0_-1px_0_#59636B,0_-20px_60px_#000] outline-none sm:max-w-md sm:rounded-[20px]";
