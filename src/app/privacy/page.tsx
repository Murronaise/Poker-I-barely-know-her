import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { Camera, Bell, ChevronRight, Eye, Lock, Mail, Smartphone, Spade, Users, Vote, Wallet, type LucideIcon } from "@/components/icons";
import BackLink from "@/components/BackLink";
import Picture from "@/components/Picture";

// What the app keeps and who sees it, in plain words. Every line here was read off the
// database's own rules and the code on 24 December 2026, so if one of those changes,
// change this too: a wrong promise is worse than none.

export const metadata: Metadata = {
  title: "Your privacy",
  description: "What Poker Tracker keeps about you, who can see it, and how to take it away.",
};

const KEPT: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Mail, title: "Your account", text: "Your email address and player name, plus a photo and a line about you if you add them. Your password is scrambled, so nobody can read it." },
  { icon: Spade, title: "Your nights", text: "When you played, what you bought in for, what you cashed out, your food, and whether it's been paid." },
  { icon: Vote, title: "What you say", text: "Your answers to which nights you can do, side bets, reactions, and any feedback you send." },
  { icon: Camera, title: "Photos you add", text: "Pictures from a night. Where they were taken is wiped off before they leave your phone, and you can remove yours whenever you like." },
  { icon: Wallet, title: "How to pay you", text: "Your Monzo or PayPal name, if you add one. Never your bank or card details." },
  { icon: Eye, title: "Your visits", text: "Which pages you open and when, and the kind of phone or browser you use. It's wiped after about six months." },
  { icon: Bell, title: "Your alerts", text: "Where to send them, if you turn them on, and which ones you want." },
];

const SEEN: { icon: LucideIcon; tone: string; who: string; text: string }[] = [
  { icon: Users, tone: "text-cyan-300", who: "Anyone with the link", text: "Names, profile photos, results, the leaderboards, who's in for a night and who's paid. You don't need to log in to see those. A host's Monzo or PayPal name is there too, so people can pay them." },
  { icon: Camera, tone: "text-amber-300", who: "Anyone who's logged in", text: "Photos from a night." },
  { icon: Lock, tone: "text-violet-300", who: "Only you and the hosts", text: "Your email address, your own Monzo or PayPal name, your visits, your feedback, and chip counts you send in. Hosts can keep private notes about a night as well." },
  { icon: Smartphone, tone: "text-[#7DFF62]", who: "Nobody but you", text: "The cards you put into the Hand Helper. They stay on your phone and are never sent anywhere." },
];

export default function PrivacyPage() {
  return (
    <main className="relative flex-1 overflow-x-clip bg-[radial-gradient(circle_at_top,_rgba(232,201,143,0.08)_0%,_rgba(7,9,9,1)_55%)] px-4 py-5 text-[#FBF2E0] md:min-h-0 md:overflow-y-auto md:px-6 xl:px-12">
      <div className="relative mx-auto max-w-3xl">
        <BackLink fallbackHref="/account" fallbackLabel="Me" className="mb-5" />

        <header className="rise-in flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-black leading-[1.05] tracking-tight text-balance md:text-5xl">What the app knows about you</h1>
            <p className="mt-3 text-base text-white/70 md:text-lg">It keeps what the game needs. There are no adverts, and nothing&apos;s sold.</p>
          </div>
          <Picture name="safe" eager className="h-auto w-28 shrink-0 drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)] md:w-44" />
        </header>

        <Part title="What it keeps">
          <ul className="grid gap-3 md:grid-cols-2">
            {KEPT.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-cyan-400/25 bg-cyan-400/10">
                  <Icon size={19} className="text-cyan-300" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h3 className="font-black tracking-tight">{title}</h3>
                  <p className="mt-0.5 text-[15px] leading-snug text-white/70">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Part>

        <Part title="Who can see it">
          <ul className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            {SEEN.map(({ icon: Icon, tone, who, text }) => (
              <li key={who} className="flex gap-3.5 border-b border-white/10 p-4 last:border-b-0 md:p-5">
                <Icon size={22} className={`mt-0.5 shrink-0 ${tone}`} aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className={`text-lg font-black leading-tight tracking-tight ${tone}`}>{who}</h3>
                  <p className="mt-1 text-[15px] leading-snug text-white/75">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Part>

        <Part title="Where it lives">
          <p className="text-[15px] leading-relaxed text-white/75">
            A company called Supabase stores it, and one called Vercel runs the site. Alerts reach your phone through
            whoever makes your browser, like Apple or Google. A backup&apos;s made every week and the last eight are kept.
            The app also leaves small files called cookies on your phone, to keep you logged in and to count visits.
          </p>
        </Part>

        <Part title="Taking it away">
          <p className="text-[15px] leading-relaxed text-white/75">
            On your Me page you can download your nights, turn alerts off, or delete your account. Deleting it removes your
            email, votes, feedback, alerts and visits. Backups can hold them for up to eight weeks more. The nights you
            played stay, with your name, because they&apos;re everyone else&apos;s history too. If you&apos;d like your photo or name taken off, ask a host.
          </p>
          <Link
            href="/account"
            className="group mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#7DFF62]/50 bg-[#7DFF62]/10 px-5 text-base font-black text-[#7DFF62] transition-colors hover:bg-[#7DFF62]/20"
          >
            Open Me
            <ChevronRight size={18} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        </Part>
      </div>
    </main>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="mb-3 text-xl font-black tracking-tight md:text-2xl">{title}</h2>
      {children}
    </section>
  );
}
