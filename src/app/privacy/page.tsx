import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { Camera, Bell, Eye, Lock, Mail, Smartphone, Spade, Users, Vote, Wallet, type LucideIcon } from "@/components/icons";
import BackLink from "@/components/BackLink";
import { GO } from "@/components/vault/kit";

// What the app keeps and who sees it, in plain words. Every line here was read off the
// database's own rules and the code on 24 December 2026, so if one of those changes,
// change this too: a wrong promise is worse than none.

export const metadata: Metadata = {
  title: "Your privacy",
  description: "What the app keeps about you, who can see it, and how to take it away.",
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

const SEEN: { icon: LucideIcon; who: string; text: string }[] = [
  { icon: Users, who: "Anyone with the link", text: "Names, profile photos, results, the leaderboards, who's in for a night and who's paid. You don't need to log in to see those. A host's Monzo or PayPal name is there too, so people can pay them." },
  { icon: Camera, who: "Anyone who's logged in", text: "Photos from a night." },
  { icon: Lock, who: "Only you and the hosts", text: "Your email address, your own Monzo or PayPal name, your visits, your feedback, and chip counts you send in. Hosts can keep private notes about a night as well." },
  { icon: Smartphone, who: "Nobody but you", text: "The cards you put into the Hand Helper. They stay on your phone and are never sent anywhere." },
];

export default function PrivacyPage() {
  return (
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-[520px] px-5 pb-12 pt-3">
        <BackLink fallbackHref="/account" fallbackLabel="Me" className="mb-3" />

        <header className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-[26px] font-bold leading-tight text-balance">What the app knows about you</h1>
            <p className="mt-1.5 text-[17px] leading-snug text-[#C9C4B8]">It keeps what the game needs. There are no adverts, and nothing&apos;s sold.</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
          <img src="/vault/obj/lock.webp" alt="" className="h-auto w-24 shrink-0" />
        </header>

        <Part title="What it keeps">
          <ul>
            {KEPT.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3.5 border-b border-white/[0.08] py-3.5">
                <Icon size={27} className="shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold leading-tight">{title}</h3>
                  <p className="mt-0.5 text-[15px] leading-snug text-[#C9C4B8]">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Part>

        <Part title="Who can see it">
          <ul>
            {SEEN.map(({ icon: Icon, who, text }) => (
              <li key={who} className="flex gap-3.5 border-b border-white/[0.08] py-3.5">
                <Icon size={27} className="shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h3 className="text-[17px] font-bold leading-tight">{who}</h3>
                  <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </Part>

        <Part title="Where it lives">
          <p className="text-[17px] leading-snug text-[#C9C4B8]">
            A company called Supabase stores it, and one called Vercel runs the site. Alerts reach your phone through
            whoever makes your browser, like Apple or Google. A backup&apos;s made every week and the last eight are kept.
            The app also leaves small files called cookies on your phone, to keep you logged in and to count visits.
          </p>
        </Part>

        <Part title="Taking it away">
          <p className="text-[17px] leading-snug text-[#C9C4B8]">
            On your Me page you can download your nights, turn alerts off, or delete your account. Deleting it removes your
            email, votes, feedback, alerts and visits. Backups can hold them for up to eight weeks more. The nights you
            played stay, with your name, because they&apos;re everyone else&apos;s history too. If you&apos;d like your photo or name taken off, ask a host.
          </p>
          <Link
            href="/account"
            className={`${GO} mt-5 w-full`}
          >
            Open Me
          </Link>
        </Part>
      </div>
    </main>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="mb-1 text-[22px] font-bold">{title}</h2>
      {children}
    </section>
  );
}
