"use client";

// Small "couldn't load" state with a retry button. Used where a failed
// database read must NOT be shown as "nothing owed / nobody paid" (money
// screens). Same card styling as the rest of the app.

import { AlertTriangle, RefreshCw } from "@/components/icons";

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
      className={`flex items-center justify-between gap-3 flex-wrap border-y border-white/[0.08] py-2 ${className}`}
    >
      <p className="flex items-center gap-2 min-w-0 text-[15px] font-semibold text-white">
        <AlertTriangle size={16} className="text-red-400 shrink-0" aria-hidden="true" />
        <span>Couldn&apos;t load {what}.</span>
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-[15px] font-semibold text-[#7DFF62] transition-colors hover:text-white"
      >
        <RefreshCw size={15} aria-hidden="true" />
        Tap to retry
      </button>
    </div>
  );
}
