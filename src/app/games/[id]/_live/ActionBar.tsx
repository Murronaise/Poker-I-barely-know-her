"use client";

// The row of brass buttons along the bottom of a game night on a phone.

import type { ReactNode } from "react";
import { Brass } from "@/components/icons";

export type Action = { id: string; icon: string; label: string; onClick: () => void; disabled?: boolean; /** Opens something. */ opens?: boolean };

export default function ActionBar({ actions, children }: { actions: Action[]; /** A line above the buttons. */ children?: ReactNode }) {
  return (
    <div className="bg-[#070909] px-2 pb-[calc(0.35rem+env(safe-area-inset-bottom,0px))]">
      {children}
      <div className="flex justify-between">
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={a.onClick}
            disabled={a.disabled}
            aria-haspopup={a.opens ? "dialog" : undefined}
            className="flex min-h-[62px] min-w-0 flex-auto flex-col items-center justify-center gap-1 rounded-xl text-[14px] font-semibold leading-tight text-white transition-colors active:bg-white/10 disabled:opacity-50 max-[359px]:text-[13px]"
          >
            <Brass name={a.icon} size={30} />
            <span className="whitespace-nowrap">{a.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
