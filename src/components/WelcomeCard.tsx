"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Spade, CalendarCheck, Download, Trophy } from "lucide-react";

type Props = {
  playerName: string;
  /** Where "RSVP to next game" goes — an in-page anchor on /account. */
  rsvpHref?: string;
  className?: string;
};

// First-run state for a signed-in player who has no games on record yet.
export default function WelcomeCard({ playerName, rsvpHref = "/games/poll", className = "" }: Props) {
  const actions = [
    { href: rsvpHref, label: "RSVP to next game", icon: CalendarCheck, tone: "primary" as const },
    { href: "/install", label: "Install the app", icon: Download, tone: "ghost" as const },
    { href: "/leaderboards", label: "See leaderboards", icon: Trophy, tone: "ghost" as const },
  ];
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      aria-labelledby="welcome-heading"
      className={`bg-white/5 backdrop-blur-xl border border-[#39FF14]/30 shadow-[0_0_24px_rgba(57,255,20,0.08)] rounded-2xl p-5 md:p-6 ${className}`}
    >
      <div className="flex items-center gap-3 mb-3">
        <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20">
          <Spade className="text-[#39FF14]" size={20} aria-hidden="true" />
        </div>
        <h2 id="welcome-heading" className="text-lg md:text-xl font-black uppercase tracking-tight">
          Welcome, {playerName}
        </h2>
      </div>
      <p className="text-sm md:text-base text-white/60 max-w-xl">
        This is the home game&apos;s tracker. It keeps every session, buy-in, cash-out and
        settlement in one place, so you can see your results, who owes who, and how you stack
        up on the leaderboards. Your stats and charts appear here after your first session.
      </p>
      <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
        {actions.map((a, i) => (
          <motion.div
            key={a.label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 + i * 0.07, duration: 0.3 }}
            className="sm:flex-1"
          >
            <Link
              href={a.href}
              className={`min-h-11 w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-xs md:text-sm font-black uppercase tracking-widest border transition-colors ${
                a.tone === "primary"
                  ? "bg-[#39FF14]/20 hover:bg-[#39FF14]/30 border-[#39FF14]/50 text-[#39FF14]"
                  : "bg-white/5 hover:bg-white/10 border-white/10 hover:border-white/30 text-white/80"
              }`}
            >
              <a.icon size={16} aria-hidden="true" />
              {a.label}
            </Link>
          </motion.div>
        ))}
      </div>
    </motion.section>
  );
}
