import type { ReactNode } from "react";

/**
 * Page header used by Games and Players: a tinted glass badge, a small cyan
 * line, a white-into-green title and one line of explanation. Matches the
 * headers on Polls and Stats.
 */
export default function PageTitle({
  icon,
  eyebrow,
  title,
  subtitle,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="flex items-center gap-3.5">
      <div className="relative shrink-0 grid place-items-center w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-br from-[#39FF14]/20 via-[#39FF14]/5 to-cyan-400/15 border border-[#39FF14]/30 shadow-[0_0_24px_rgba(57,255,20,0.18)] text-[#39FF14] [&_svg]:drop-shadow-[0_0_6px_rgba(57,255,20,0.6)]">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-black tracking-[0.25em] uppercase text-cyan-300/80 mb-1">{eyebrow}</p>
        <h1 className="text-[1.7rem] md:text-4xl font-black tracking-tight uppercase leading-none bg-gradient-to-r from-white via-white to-[#39FF14] bg-clip-text text-transparent">
          {title}
        </h1>
        <p className="text-white/60 text-sm md:text-base mt-1.5">{subtitle}</p>
      </div>
    </div>
  );
}
