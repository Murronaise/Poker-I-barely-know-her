"use client";

// A clubhouse key fob with the new member's name stamped on it, updating live
// as they type. Decorative only: the name field below is the real input.

export default function KeyTag({ name }: { name: string }) {
  const hasName = name.length > 0;
  return (
    <div aria-hidden="true" className="flex items-center justify-center pb-1">
      <div className="relative flex items-center">
        {/* Key ring */}
        <div className="h-7 w-7 -mr-2 rounded-full border-2 border-white/25 bg-transparent" />
        {/* Fob */}
        <div className="relative flex h-12 min-w-0 max-w-[15rem] items-center gap-3 rounded-l-full rounded-r-xl border border-[#39FF14]/40 bg-gradient-to-r from-[#39FF14]/15 via-[#39FF14]/[0.06] to-white/[0.03] pl-3 pr-4 shadow-[0_0_18px_rgba(57,255,20,0.15)]">
          {/* Punched hole */}
          <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20 bg-[#0E1117] shadow-[inset_0_1px_3px_rgba(0,0,0,0.9)]" />
          <div className="min-w-0">
            <div className="text-[10px] font-black uppercase tracking-[0.3em] text-[#39FF14]/70">Member</div>
            <div
              className={`truncate font-black uppercase tracking-wide leading-tight ${
                hasName ? "text-white text-base" : "text-white/50 text-sm"
              }`}
            >
              {hasName ? name : "Your name here"}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
