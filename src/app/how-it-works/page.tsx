"use client";

import type { ComponentType } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  BookOpen,
  CalendarDays,
  Lock,
  Spade,
  Club,
  Banknote,
  BarChart3,
  Lightbulb,
  ArrowRight,
  type LucideIcon,
} from "lucide-react";
import BackLink from "@/components/BackLink";
import VotingDemo from "./_demos/VotingDemo";
import LockInDemo from "./_demos/LockInDemo";
import LiveTableDemo from "./_demos/LiveTableDemo";
import OmahaRulesDemos from "./_demos/OmahaRulesDemos";
import SettleUpDemo from "./_demos/SettleUpDemo";
import StatsDemo from "./_demos/StatsDemo";

// A calm, static reference page: nothing to dismiss, nothing stored. It is
// written for friends who've never opened the app, and as a reminder for
// regulars that a feature exists. Every claim here should match what the
// app actually does; if a feature changes, change the words here too.
// The same goes for the little looping demos in ./_demos.

type Section = {
  id: string;
  icon: LucideIcon;
  title: string;
  intro: string;
  points: { heading: string; body: string }[];
  link: { href: string; label: string };
  /** A looping picture of the feature. The grab-bag section has none. */
  Demo?: ComponentType;
};

const SECTIONS: Section[] = [
  {
    id: "voting",
    Demo: VotingDemo,
    icon: CalendarDays,
    title: "Voting on a game night",
    intro:
      "The Polls page shows the nights the game could happen. This is where everyone says what they can make, so the host doesn't have to chase people on WhatsApp.",
    points: [
      {
        heading: "Tap a night to vote",
        body: "Next Nights, at the top, has the weekends we're most likely to play, with who's in and how many more are needed. The full calendar is underneath. Tap a night in either and a little sheet opens with three choices: Yes, Maybe or Can't make it. You'll also see who else has said what. You need to be signed in to vote.",
      },
      {
        heading: "Changed your mind? No problem",
        body: "Tap a different answer to switch, or tap the same one again to clear your vote. After you vote there's a few seconds to hit Undo as well.",
      },
      {
        heading: "What the colours mean",
        body: "Green means you're in, yellow means maybe, red means you said no, and an empty circle means you haven't answered yet. A padlock means that night is locked in. A gold star marks a bank holiday weekend. There's a key at the top of the page if you forget.",
      },
      {
        heading: "Which nights are on offer",
        body: "Fridays and Saturdays, plus the night before a bank holiday. You can vote on any of them, as many as you like.",
      },
    ],
    link: { href: "/games/poll", label: "Open the Polls page" },
  },
  {
    id: "locking-in",
    Demo: LockInDemo,
    icon: Lock,
    title: "How a game gets locked in",
    intro:
      "Nobody has to press a button for it to be official. When enough people say Yes to a night that's coming up soon, the app locks it in by itself.",
    points: [
      {
        heading: "Enough yeses",
        body: "A night needs at least 4 people saying Yes. Maybe and Can't make it don't count towards that. (The host can change the number, so if the app behaves differently from this page, ask them.)",
      },
      {
        heading: "Close enough to the date",
        body: "The app checks once each morning. It locks in a night that's within the next 7 days and has enough yeses. So if a night is three weeks away, it just waits.",
      },
      {
        heading: "One night per weekend",
        body: "If a weekend already has a locked-in night, the app leaves it there. If two nights on the same weekend both have enough yeses, the one with more yeses wins. If it's a tie, the later night wins.",
      },
      {
        heading: "What you'll get",
        body: "If you have alerts switched on, you'll get a \"Game on\" message when a night is locked in. You can still vote Yes, Maybe or No on a locked-in night, so late joiners are welcome. The host can also lock a night in by hand, or call it off, and you'll get a message for that too.",
      },
    ],
    link: { href: "/games/poll", label: "See what's locked in" },
  },
  {
    id: "live-table",
    Demo: LiveTableDemo,
    icon: Spade,
    title: "The live table",
    intro:
      "On the night, the host runs the game from their phone. It keeps track of the money and the clock so nobody has to do sums at the end.",
    points: [
      {
        heading: "Buy-ins and rebuys",
        body: "Everyone's buy-in is logged as they sit down. If you go again, the host taps a rebuy button and it's added to your total. Every tap goes in a log, so a slip can be fixed afterwards.",
      },
      {
        heading: "Guests for one night",
        body: "Brought a mate who isn't a regular? The host can add them as a guest for the night, with a name and a buy-in. They're tagged Guest, and they don't have an account, so you settle up with them in person.",
      },
      {
        heading: "Bust-outs and cash-outs",
        body: "When you're out, the host taps Bust. When you leave with chips, they enter what you cashed out. The app works out your profit or loss for the night from that: what you took out minus what you put in.",
      },
      {
        heading: "The blind timer",
        body: "The clock counts down each blind level and moves on to the next one. It can be put on a TV so the whole table can see it.",
      },
      {
        heading: "Watching from your own phone",
        body: "You don't have to be the host to follow the game. Open the live game and you can watch it update as it happens: who's still in, the pot, rebuys and busts. If you're playing, there's a \"Count your chips\" button to tell the host how many chips you've got left, or to ask for a swap. If you're playing, you can also add a side bet for a bit of fun. Those are bragging rights only, with no money involved.",
      },
      {
        heading: "When the night ends",
        body: "The host ends the game and it's saved to the history. From then on it counts towards the stats and leaderboards. The end screen names the night's winner and has a Settle Up button. Everyone who played can then react to the night with an emoji, and the reactions show on the game's history page too.",
      },
    ],
    link: { href: "/games", label: "Go to Games" },
  },
  {
    id: "omaha-rules",
    Demo: OmahaRulesDemos,
    icon: Club,
    title: "How to play Omaha",
    intro:
      "This group plays Omaha, not Texas Hold'em — the hole cards and the hand rule are different, and that's the thing that causes most arguments at the table. Here's the short version.",
    points: [
      {
        heading: "4 hole cards, not 2",
        body: "Everyone is dealt 4 hole cards instead of Hold'em's 2. They're yours alone — nobody else at the table can use them.",
      },
      {
        heading: "The rule that causes the arguments",
        body: "You must use exactly 2 of your 4 hole cards and exactly 3 of the 5 board cards to make your best 5-card hand. Not 1-and-4, not 3-and-2, not \"whatever's best\" — always 2 from your hand and 3 from the board.",
      },
      {
        heading: "Four betting rounds",
        body: "Pre-flop (before any board card), the flop (the first 3 board cards), the turn (a 4th) and the river (a 5th). There's a round of betting before and after each one.",
      },
      {
        heading: "Showdown",
        body: "Whoever's best 5-card hand ranks highest wins the pot, in the usual order from high card up to royal flush. An exact tie splits the pot evenly.",
      },
    ],
    link: { href: "/games", label: "Go watch a live game" },
  },
  {
    id: "settling-up",
    Demo: SettleUpDemo,
    icon: Banknote,
    title: "Settling up",
    intro:
      "After the game, the app tells everyone exactly what they owe or are owed. It's all worked out for you, with the host as the one person everybody pays or gets paid by.",
    points: [
      {
        heading: "One number per person",
        body: "Your number is what you cashed out, minus what you put in, minus your share of any food that was ordered. If it's negative you pay the host. If it's positive, the host pays you. If you came out exactly level and had no food, there's nothing to do.",
      },
      {
        heading: "Paying the host",
        body: "If the host has added their Monzo or PayPal, you'll see a button next to what you owe that opens the right payment screen with the amount already filled in.",
      },
      {
        heading: "Getting paid",
        body: "If you won, the host pays you, usually by PayPal. If you also owe the host from another night, they can pay you just the difference and tick both nights off together, rather than money going back and forth.",
      },
      {
        heading: "Who's paid up",
        body: "When money has changed hands, the host ticks that person as Paid. The game's Payments tab shows the tick for everyone. If a game is edited after someone's been ticked, it'll say how much extra they now owe.",
      },
      {
        heading: "Your balance",
        body: "Your Account page adds up every night into one line: \"You owe £X\" or \"You're owed £X\". The same note shows on the Dashboard whenever there's something outstanding. There's also a Download my data button on your Account page if you'd like your own games and payments as a spreadsheet.",
      },
    ],
    link: { href: "/account#balance", label: "Check your balance" },
  },
  {
    id: "stats",
    Demo: StatsDemo,
    icon: BarChart3,
    title: "Leaderboards and stats",
    intro:
      "Every finished game feeds the numbers. Nothing is typed in twice: it all comes from the nights you actually played.",
    points: [
      {
        heading: "What counts as a win",
        body: "A night is a win if you finished with more money than you put in. Finishing exactly level isn't a win or a loss. Food spend is kept separate and doesn't change whether you won.",
      },
      {
        heading: "Leaderboards",
        body: "Lots of little tables, from the Rich List (total profit) to Probably Cheating (how often you finish up) and Part of the Furniture (most nights played). Tap a tab to switch. Some are based on averages, so you need at least 3 nights to appear in those.",
      },
      {
        heading: "Seasons",
        body: "You can look at All time, a whole year, or a single quarter. A quarter's champion needs to have played at least 2 nights in it. When a quarter finishes you get a Season Wrap with the highlights.",
      },
      {
        heading: "Stats page",
        body: "Pot sizes night by night, the Hall of Records (biggest pot, longest game, biggest single-night win) and a table of how much each player has bought in, all time.",
      },
      {
        heading: "Your profile and rivals",
        body: "Every player has a profile with their form, streaks and badges. Rivals lets you put two players head to head.",
      },
    ],
    link: { href: "/leaderboards", label: "Open the Leaderboards" },
  },
  {
    id: "good-to-know",
    icon: Lightbulb,
    title: "Handy things to know",
    intro: "A few small things that make it nicer to use.",
    points: [
      {
        heading: "Put it on your home screen",
        body: "It works like a normal app once it's added to your phone. The Install guide has the steps for iPhone and Android.",
      },
      {
        heading: "Turn on alerts",
        body: "Alerts are how you hear that a game is on, or off, and when the weekend's reminders go out. You can switch them on from the Account page.",
      },
      {
        heading: "Something looks wrong?",
        body: "Tell the host, or tap Send Feedback in the menu (under More on a phone, in your account menu on a computer) to send them a bug or an idea from inside the app. They can fix a game's numbers after it's been saved, and the changes show up everywhere.",
      },
      {
        heading: "What's new",
        body: "The What's New page lists everything that's been added or fixed, with the newest at the top.",
      },
    ],
    link: { href: "/install", label: "Open the Install guide" },
  },
];

const fade = {
  hidden: { opacity: 0, y: 14 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: Math.min(i, 6) * 0.06, duration: 0.35, ease: "easeOut" as const },
  }),
};

/** "01", "02"… — chapter numbers set like a printed rulebook. */
const chapterNo = (i: number) => String(i + 1).padStart(2, "0");

export default function HowItWorksPage() {
  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-3xl lg:max-w-5xl mx-auto">
        <BackLink fallbackHref="/" fallbackLabel="Dashboard" className="mb-6" />

        {/* Title page: a handbook cover with a spine down the left. */}
        <motion.header
          initial="hidden"
          animate="show"
          custom={0}
          variants={fade}
          className="relative mb-6 overflow-hidden rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl pl-6 pr-5 py-5 md:pl-8 md:pr-7 md:py-6"
        >
          {/* Spine */}
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-2 bg-gradient-to-b from-[#39FF14] via-[#39FF14]/60 to-[#22d3ee]/60 shadow-[0_0_18px_rgba(57,255,20,0.45)]"
          />
          {/* Stitching beside the spine */}
          <span
            aria-hidden="true"
            className="absolute inset-y-3 left-3.5 border-l border-dashed border-white/15"
          />
          {/* Faint oversized book mark behind the title */}
          <BookOpen
            aria-hidden="true"
            size={150}
            strokeWidth={1}
            className="pointer-events-none absolute -right-6 -bottom-8 text-[#39FF14]/[0.06]"
          />
          <div className="relative flex items-center gap-3 mb-3">
            <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/30 shadow-[0_0_14px_rgba(57,255,20,0.2)] shrink-0">
              <BookOpen className="text-[#39FF14]" size={22} aria-hidden="true" />
            </div>
            <div>
              <p className="flex items-center gap-2 text-[#39FF14] text-xs font-black tracking-widest uppercase mb-1">
                Guide
                <span aria-hidden="true" className="text-white/50">
                  · Player&apos;s handbook
                </span>
              </p>
              <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
                How it works
              </h1>
            </div>
          </div>
          <p className="relative text-white/60 text-base max-w-xl">
            A quick tour of what this app does, in plain English. There&apos;s nothing to set up
            and nothing to remember. Come back whenever you need a reminder.
          </p>
          <p
            aria-hidden="true"
            className="relative mt-4 inline-flex items-center gap-2 rounded-md border border-[#22d3ee]/30 bg-[#22d3ee]/10 px-2 py-1 text-[10px] font-black tracking-widest uppercase text-[#22d3ee]"
          >
            {SECTIONS.length} chapters
          </p>
        </motion.header>

        <div className="lg:grid lg:grid-cols-[13.5rem_minmax(0,1fr)] lg:gap-6 lg:items-start">
          {/* Contents page — on wide screens it becomes a running index that
              stays beside the chapters as you scroll. */}
          <motion.nav
            id="contents"
            aria-label="Sections on this page"
            initial="hidden"
            animate="show"
            custom={1}
            variants={fade}
            className="scroll-mt-20 mb-6 lg:mb-0 lg:sticky lg:top-4 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl p-4"
          >
            <p
              aria-hidden="true"
              className="mb-2 flex items-center gap-2 text-[10px] font-black tracking-[0.3em] uppercase text-white/55"
            >
              Contents
              <span className="h-px flex-1 bg-white/10" />
            </p>
            <ol className="flex flex-col">
              {SECTIONS.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="group flex items-center gap-2.5 min-h-11 -mx-2 px-2 rounded-lg transition-all hover:bg-[#39FF14]/[0.07] hover:shadow-[inset_2px_0_0_#39FF14]"
                  >
                    <span
                      aria-hidden="true"
                      className="font-mono text-xs font-black tabular-nums text-[#39FF14]/70 group-hover:text-[#39FF14] group-hover:[text-shadow:0_0_8px_rgba(57,255,20,0.7)]"
                    >
                      {chapterNo(i)}
                    </span>
                    <s.icon size={14} className="shrink-0 text-white/50 group-hover:text-[#39FF14]" aria-hidden="true" />
                    <span className="text-xs font-bold tracking-wider uppercase leading-snug text-white/70 group-hover:text-white">
                      {s.title}
                    </span>
                    {/* Dot leaders, like a printed contents page (phones and tablets only — the side index is too narrow). */}
                    <span
                      aria-hidden="true"
                      className="lg:hidden flex-1 min-w-4 self-center translate-y-1 border-b border-dotted border-white/15"
                    />
                    <ArrowRight
                      size={12}
                      aria-hidden="true"
                      className="lg:hidden shrink-0 text-white/25 group-hover:text-[#39FF14]"
                    />
                  </a>
                </li>
              ))}
            </ol>
          </motion.nav>

          <div className="flex flex-col gap-7 pt-3 pb-8">
            {SECTIONS.map((s, i) => (
              <motion.section
                key={s.id}
                id={s.id}
                aria-labelledby={`${s.id}-heading`}
                initial="hidden"
                animate="show"
                custom={i + 2}
                variants={fade}
                className="relative scroll-mt-20"
              >
                {/* Chapter tab sticking up off the page, like a divider in a binder. */}
                <div
                  aria-hidden="true"
                  className="relative z-10 ml-4 -mb-px inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#39FF14]/30 bg-[#16201a] px-3 py-1 text-[10px] font-black tracking-[0.25em] uppercase text-[#39FF14] shadow-[0_-4px_14px_rgba(57,255,20,0.12)]"
                >
                  <s.icon size={11} />
                  Chapter {chapterNo(i)}
                </div>

                <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl pl-5 pr-4 py-5 md:pl-7 md:pr-6 md:py-6">
                  {/* Neon page edge along the binding */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#39FF14] to-[#39FF14]/10 shadow-[0_0_12px_rgba(57,255,20,0.4)]"
                  />

                  <div className="flex items-start justify-between gap-3 mb-4">
                    <h2
                      id={`${s.id}-heading`}
                      className="pt-1 text-lg md:text-xl font-black tracking-widest uppercase leading-tight"
                    >
                      <span className="sr-only">{i + 1}. </span>
                      {s.title}
                    </h2>
                    {/* Big stamped chapter number */}
                    <span
                      aria-hidden="true"
                      className="shrink-0 -rotate-6 rounded-lg border-2 border-[#39FF14]/40 px-2 py-0.5 font-mono text-3xl md:text-4xl font-black leading-none tabular-nums text-transparent [-webkit-text-stroke:1.5px_rgba(57,255,20,0.75)] shadow-[0_0_14px_rgba(57,255,20,0.18),inset_0_0_10px_rgba(57,255,20,0.12)]"
                    >
                      {chapterNo(i)}
                    </span>
                  </div>

                  {s.Demo && <s.Demo />}
                  <p className="text-base text-white/70 mb-4 border-l-2 border-[#22d3ee]/40 pl-3">{s.intro}</p>

                  {/* Numbered clauses, rulebook style: 1.1, 1.2… */}
                  <dl className="flex flex-col divide-y divide-white/5 rounded-xl border border-white/5 bg-black/20">
                    {s.points.map((p, j) => (
                      <div key={p.heading} className="flex gap-3 px-3.5 py-3 md:px-4">
                        <span
                          aria-hidden="true"
                          className="w-7 shrink-0 pt-0.5 font-mono text-[11px] font-black tabular-nums text-[#22d3ee]/80"
                        >
                          {i + 1}.{j + 1}
                        </span>
                        <div className="min-w-0">
                          <dt className="text-sm font-black tracking-wide text-[#39FF14]/90 mb-1">{p.heading}</dt>
                          <dd className="text-sm md:text-base text-white/70 leading-relaxed">{p.body}</dd>
                        </div>
                      </div>
                    ))}
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-dashed border-white/10 pt-4">
                    <span aria-hidden="true" className="text-[10px] font-black tracking-[0.3em] uppercase text-white/50">
                      See also
                    </span>
                    <Link
                      href={s.link.href}
                      className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-[#39FF14]/30 bg-[#39FF14]/10 text-xs font-black tracking-widest uppercase text-[#39FF14] hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] transition-all"
                    >
                      {s.link.label}
                      <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </motion.section>
            ))}

            {/* Colophon */}
            <div className="flex items-center gap-3 pt-1 text-[10px] font-black tracking-[0.3em] uppercase text-white/50">
              <span aria-hidden="true" className="h-px flex-1 bg-white/10" />
              <a href="#contents" className="inline-flex items-center min-h-11 px-2 hover:text-[#39FF14] transition-colors">
                Back to contents
              </a>
              <span aria-hidden="true" className="h-px flex-1 bg-white/10" />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
