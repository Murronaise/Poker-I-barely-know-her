"use client";

import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import {
  Trophy, Sparkles, Crown, Medal, Dices, TrendingUp, Flame, RefreshCw, Rocket, Skull,
  type LucideIcon,
} from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import ShareAwardsButton from "@/components/ShareAwardsButton";
import type { Award, AwardId } from "@/lib/awards";

const STYLE: Record<AwardId, { icon: LucideIcon; text: string; border: string; glow: string; grad: string }> = {
  "biggest-winner": { icon: Crown, text: "text-yellow-400", border: "border-yellow-400/50", glow: "hover:shadow-[0_0_28px_rgba(250,204,21,0.4)]", grad: "from-yellow-400/20 to-[#39FF14]/10" },
  "season-champion": { icon: Medal, text: "text-[#39FF14]", border: "border-[#39FF14]/40", glow: "hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]", grad: "from-[#39FF14]/20 to-cyan-400/10" },
  "luckiest-night": { icon: Dices, text: "text-cyan-400", border: "border-cyan-400/40", glow: "hover:shadow-[0_0_20px_rgba(34,211,238,0.4)]", grad: "from-cyan-400/20 to-blue-500/10" },
  "most-improved": { icon: TrendingUp, text: "text-[#39FF14]", border: "border-[#39FF14]/40", glow: "hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]", grad: "from-[#39FF14]/20 to-emerald-500/10" },
  "iron-man": { icon: Flame, text: "text-blue-400", border: "border-blue-400/40", glow: "hover:shadow-[0_0_20px_rgba(96,165,250,0.4)]", grad: "from-blue-500/20 to-cyan-400/10" },
  "most-rebuys": { icon: RefreshCw, text: "text-orange-400", border: "border-orange-400/40", glow: "hover:shadow-[0_0_20px_rgba(251,146,60,0.4)]", grad: "from-orange-500/20 to-yellow-400/10" },
  "comeback-kid": { icon: Rocket, text: "text-purple-400", border: "border-purple-400/40", glow: "hover:shadow-[0_0_20px_rgba(192,132,252,0.4)]", grad: "from-purple-500/20 to-pink-400/10" },
  "felt-collector": { icon: Skull, text: "text-red-400", border: "border-red-400/40", glow: "hover:shadow-[0_0_20px_rgba(248,113,113,0.4)]", grad: "from-red-500/20 to-orange-400/10" },
  "quarter-champion": { icon: Medal, text: "text-[#39FF14]", border: "border-[#39FF14]/40", glow: "hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]", grad: "from-[#39FF14]/20 to-cyan-400/10" },
};

export default function AwardsNight({
  year, awards, avatarMap, heading, subtitle, shareButton,
}: {
  /** Required unless `heading`/`shareButton` are both given (the quarterly
   *  wrap page passes those instead — see computeQuarterAwards). */
  year?: number;
  awards: Award[];
  avatarMap: Record<string, string>;
  /** Overrides the default "{year} Awards Night" heading. */
  heading?: string;
  /** Small line under the heading, e.g. "Oct–Dec · 8 sessions played". */
  subtitle?: string;
  /** Overrides the default `<ShareAwardsButton year={year} />`. */
  shareButton?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const avatarByLower: Record<string, string> = Object.fromEntries(
    Object.entries(avatarMap).map(([k, v]) => [k.toLowerCase(), v]),
  );
  if (awards.length === 0) return null;

  const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: reduce ? 0 : 0.09 } },
  };
  const item: Variants = {
    hidden: reduce ? { opacity: 1 } : { opacity: 0, y: 18, scale: 0.97 },
    show: { opacity: 1, y: 0, scale: 1, transition: { duration: reduce ? 0 : 0.45, ease: "easeOut" } },
  };

  return (
    <section id="awards" className="mb-6 scroll-mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-yellow-400/10 rounded-xl border border-yellow-400/30 shrink-0 relative">
            <Trophy className="text-yellow-400" size={20} />
            <Sparkles className="text-[#39FF14] absolute -top-1.5 -right-1.5" size={12} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg md:text-2xl font-black tracking-tight uppercase leading-tight truncate">
              {heading ?? `${year} Awards Night`}
            </h2>
            {subtitle && <p className="text-xs text-white/50 mt-0.5 truncate">{subtitle}</p>}
          </div>
        </div>
        {shareButton ?? (year !== undefined && <ShareAwardsButton year={year} />)}
      </div>

      <motion.div
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
        variants={container}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-40px" }}
      >
        {awards.map((a, i) => {
          const s = STYLE[a.id] ?? STYLE["season-champion"];
          const Icon = s.icon;
          const hero = i === 0;
          return (
            <motion.div key={a.id} variants={item} className={hero ? "sm:col-span-2" : ""}>
              <Link
                href={`/profile/${encodeURIComponent(a.player.toLowerCase().replace(/ /g, "-"))}`}
                className={`group relative block h-full overflow-hidden rounded-2xl border bg-gradient-to-br ${s.grad} ${s.border} bg-white/5 backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 ${s.glow} ${hero ? "p-5 md:p-6 shadow-[0_0_30px_rgba(250,204,21,0.15)]" : "p-4"}`}
              >
                <div className="flex items-center gap-1.5 mb-3 min-w-0">
                  <Icon className={`${s.text} shrink-0`} size={hero ? 18 : 16} />
                  <p className={`text-[10px] md:text-xs font-black tracking-widest uppercase truncate ${s.text}`}>
                    {a.title}
                  </p>
                </div>
                <div className="flex items-center gap-4 min-w-0">
                  <PlayerAvatar
                    name={a.player}
                    avatarUrl={avatarByLower[a.player.toLowerCase()]}
                    size={hero ? 80 : 64}
                    className="rounded-full border-2 border-white/10 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className={`font-black text-white truncate ${hero ? "text-xl md:text-2xl" : "text-lg"}`}>
                      {a.player}
                    </p>
                    <p className={`font-black tabular-nums truncate ${s.text} ${hero ? "text-3xl md:text-4xl" : "text-2xl"}`}>
                      {a.stat}
                    </p>
                  </div>
                </div>
                <p className="text-xs text-white/60 mt-3 truncate">{a.detail}</p>
                <p className="text-xs italic text-white/40 mt-1 break-words">{a.quip}</p>
              </Link>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}
