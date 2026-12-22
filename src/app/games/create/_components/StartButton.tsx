"use client";

// "Start Session", used at the foot of the setup sheet and again right beside
// "Same as last time", so a repeat of last game's setup is two taps.

import { FlaskConical, Play } from "lucide-react";

export default function StartButton({
  disabled,
  test,
  onStart,
}: {
  disabled: boolean;
  /** Practice table: amber, and says so. */
  test: boolean;
  onStart: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onStart}
      disabled={disabled}
      className={`w-full py-3.5 rounded-xl font-black text-lg tracking-widest uppercase flex items-center justify-center gap-3 transition-all active:scale-[0.98] ${
        disabled
          ? "bg-white/10 text-white/50 cursor-not-allowed"
          : test
            ? "bg-amber-400 text-black hover:bg-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.4)]"
            : "bg-[#39FF14] text-black hover:bg-[#32e011] shadow-[0_0_30px_rgba(57,255,20,0.4)]"
      }`}
    >
      {test ? <FlaskConical size={18} aria-hidden="true" /> : <Play fill="currentColor" size={18} aria-hidden="true" />}
      {test ? "Start Test Session" : "Start Session"}
    </button>
  );
}
