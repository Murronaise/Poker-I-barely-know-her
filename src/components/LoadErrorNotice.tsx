"use client";

// Small "couldn't load" state with a retry button. Used where a failed
// database read must NOT be shown as "nothing owed / nobody paid" (money
// screens). Same card styling as the rest of the app.

import { AlertTriangle, RefreshCw } from "lucide-react";

type Props = {
  /** What couldn't be loaded, e.g. "your balance". */
  what: string;
  onRetry: () => void;
  className?: string;
};

export default function LoadErrorNotice({ what, onRetry, className = "" }: Props) {
  return (
    <div
      role="alert"
      className={`flex items-center justify-between gap-3 flex-wrap rounded-xl border border-red-500/30 bg-red-500/5 px-3 py-2.5 ${className}`}
    >
      <p className="flex items-center gap-2 text-sm text-white/70 min-w-0">
        <AlertTriangle size={16} className="text-red-400 shrink-0" aria-hidden="true" />
        <span>Couldn&apos;t load {what}.</span>
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-black tracking-widest uppercase border bg-[#39FF14]/10 border-[#39FF14]/40 text-[#39FF14] hover:bg-[#39FF14]/20 transition-colors shrink-0"
      >
        <RefreshCw size={12} aria-hidden="true" />
        Tap to retry
      </button>
    </div>
  );
}
