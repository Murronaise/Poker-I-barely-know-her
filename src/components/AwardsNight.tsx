"use client";

import Link from "next/link";
import { motion, useReducedMotion, type Variants } from "framer-motion";
import { Trophy, Sparkles } from "lucide-react";
import type { CSSProperties } from "react";
import Picture from "@/components/Picture";
import PlayerAvatar from "@/components/PlayerAvatar";
import ShareAwardsButton from "@/components/ShareAwardsButton";
import { AWARD_LOOKS, splitStat } from "@/lib/award-looks";
import type { Award, AwardId } from "@/lib/awards";
import { posterVersion } from "@/lib/poster-version";

// Presentation only. Each award is a "story slide" in the wrap: `text` is the
// accent colour, `border` the slide edge, `glow` the hover glow, `grad` the
// slide wash, `blob` the oversized colour bloom behind the big number and
// `bar` the active segment of the story-progress strip. Its picture is in
// award-looks.ts.
const STYLE: Record<AwardId, { text: string; border: string; glow: string; grad: string; blob: string; bar: string }> = {
  "biggest-winner": { text: "text-yellow-400", border: "border-yellow-400/50", glow: "hover:shadow-[0_0_32px_rgba(250,204,21,0.4)]", grad: "from-yellow-400/25 via-yellow-400/5 to-[#39FF14]/10", blob: "bg-yellow-400/30", bar: "bg-yellow-400" },
  "season-champion": { text: "text-[#39FF14]", border: "border-[#39FF14]/40", glow: "hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]", grad: "from-[#39FF14]/20 via-transparent to-cyan-400/10", blob: "bg-[#39FF14]/25", bar: "bg-[#39FF14]" },
  "luckiest-night": { text: "text-cyan-400", border: "border-cyan-400/40", glow: "hover:shadow-[0_0_20px_rgba(34,211,238,0.4)]", grad: "from-cyan-400/20 via-transparent to-blue-500/10", blob: "bg-cyan-400/25", bar: "bg-cyan-400" },
  "most-improved": { text: "text-[#39FF14]", border: "border-[#39FF14]/40", glow: "hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]", grad: "from-[#39FF14]/20 via-transparent to-emerald-500/10", blob: "bg-emerald-400/25", bar: "bg-[#39FF14]" },
  "iron-man": { text: "text-blue-400", border: "border-blue-400/40", glow: "hover:shadow-[0_0_20px_rgba(96,165,250,0.4)]", grad: "from-blue-500/20 via-transparent to-cyan-400/10", blob: "bg-blue-500/25", bar: "bg-blue-400" },
  "most-rebuys": { text: "text-orange-400", border: "border-orange-400/40", glow: "hover:shadow-[0_0_20px_rgba(251,146,60,0.4)]", grad: "from-orange-500/20 via-transparent to-yellow-400/10", blob: "bg-orange-500/25", bar: "bg-orange-400" },
  "comeback-kid": { text: "text-purple-400", border: "border-purple-400/40", glow: "hover:shadow-[0_0_20px_rgba(192,132,252,0.4)]", grad: "from-purple-500/20 via-transparent to-pink-400/10", blob: "bg-purple-500/25", bar: "bg-purple-400" },
  "felt-collector": { text: "text-red-400", border: "border-red-400/40", glow: "hover:shadow-[0_0_20px_rgba(248,113,113,0.4)]", grad: "from-red-500/20 via-transparent to-orange-400/10", blob: "bg-red-500/25", bar: "bg-red-400" },
  "quarter-champion": { text: "text-[#39FF14]", border: "border-[#39FF14]/40", glow: "hover:shadow-[0_0_20px_rgba(57,255,20,0.4)]", grad: "from-[#39FF14]/20 via-transparent to-cyan-400/10", blob: "bg-[#39FF14]/25", bar: "bg-[#39FF14]" },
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
  /** Overrides the default ShareAwardsButton. */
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
  const total = awards.length;
  const pad = (n: number) => String(n).padStart(2, "0");

  return (
    <section id="awards" className="mb-10 scroll-mt-4">
      {/* Chapter header */}
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative p-2.5 rounded-xl bg-yellow-400/10 border border-yellow-400/40 shadow-[0_0_18px_rgba(250,204,21,0.25)] shrink-0">
            <Trophy className="text-yellow-400" size={20} />
            <Sparkles className="text-[#39FF14] absolute -top-1.5 -right-1.5" size={12} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-black tracking-[0.2em] uppercase text-yellow-400/80">
              The awards · {total} {total === 1 ? "slide" : "slides"}
            </p>
            <h2 className="text-xl md:text-3xl font-black tracking-tight uppercase leading-none mt-1 break-words">
              {heading ?? `${year} Awards Night`}
            </h2>
            {subtitle && <p className="text-xs text-white/60 mt-1.5 break-words">{subtitle}</p>}
          </div>
        </div>
        {shareButton ?? (year !== undefined && (
          <ShareAwardsButton year={year} version={posterVersion(JSON.stringify(awards))} />
        ))}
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
          const hero = i === 0;
          const { number, unit } = splitStat(a.stat);
          // "+£39.01 a night" is too long for one line. "6 nights" isn't.
          const stacked = unit !== "" && number.includes("£");
          const longest = stacked ? number.length : a.stat.length;
          return (
            <motion.div key={a.id} variants={item} className={hero ? "sm:col-span-2" : ""}>
              <Link
                href={`/profile/${encodeURIComponent(a.player.toLowerCase().replace(/ /g, "-"))}`}
                aria-label={`${a.title}: ${a.player}, ${a.stat}`}
                className={`group relative flex flex-col h-full overflow-hidden rounded-3xl border bg-[#0E1117]/60 bg-gradient-to-br ${s.grad} ${s.border} backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 ${s.glow} focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${hero ? "p-5 md:p-7 shadow-[0_0_40px_rgba(250,204,21,0.15)]" : "p-4 md:p-5"}`}
              >
                {/* Colour bloom behind the number */}
                <div
                  aria-hidden
                  className={`pointer-events-none absolute -right-12 -top-12 rounded-full blur-3xl opacity-60 group-hover:opacity-90 transition-opacity ${s.blob} ${hero ? "w-64 h-64" : "w-40 h-40"}`}
                />

                <div aria-hidden className="prize-picture" data-hero={hero || undefined}>
                  <Picture name={AWARD_LOOKS[a.id].picture} />
                </div>

                {/* Story-progress strip: this slide lit, earlier ones dim */}
                <div aria-hidden className="relative flex gap-1 mb-4">
                  {awards.map((_, j) => (
                    <span
                      key={j}
                      className={`h-[3px] flex-1 rounded-full ${j === i ? s.bar : j < i ? "bg-white/40" : "bg-white/10"}`}
                    />
                  ))}
                </div>

                <div className="relative flex items-center justify-between gap-2 mb-3 min-w-0">
                  <p className={`over-picture min-w-0 text-xs font-black tracking-widest uppercase truncate ${s.text}`}>
                    {a.title}
                  </p>
                  <span className="over-picture text-xs font-black tracking-wider text-white/60 tabular-nums shrink-0">
                    {pad(i + 1)}/{pad(total)}
                  </span>
                </div>

                {/* The big number, a little smaller when it's a long one */}
                <p
                  className={`over-picture relative font-black tabular-nums leading-none tracking-tight ${s.text} ${hero ? "text-[calc(3rem*var(--fit))] md:text-[calc(4.5rem*var(--fit))]" : "text-[calc(2.25rem*var(--fit))] md:text-[calc(3rem*var(--fit))]"}`}
                  style={{ "--fit": Math.min(1, 8.5 / longest) } as CSSProperties}
                >
                  {stacked ? number : a.stat}
                  {stacked && <span className="mt-1 block text-lg leading-tight font-extrabold tracking-normal">{unit}</span>}
                </p>
                <p className="over-picture relative text-sm text-white/70 mt-2 break-words">{a.detail}</p>

                <div className="relative mt-auto pt-4">
                  <div className="flex items-center gap-3 min-w-0 pt-3 border-t border-white/10">
                    <PlayerAvatar
                      name={a.player}
                      avatarUrl={avatarByLower[a.player.toLowerCase()]}
                      size={hero ? 56 : 44}
                      className={`rounded-full border-2 shrink-0 ${s.border}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="over-picture text-xs font-black tracking-[0.16em] uppercase text-white/60">Goes to</p>
                      <p className={`over-picture font-black text-white truncate leading-tight ${hero ? "text-2xl md:text-3xl" : "text-lg"}`}>
                        {a.player}
                      </p>
                    </div>
                  </div>
                  <p className="over-picture text-sm italic text-white/65 mt-2.5 break-words text-pretty">&ldquo;{a.quip}&rdquo;</p>
                </div>
              </Link>
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}
