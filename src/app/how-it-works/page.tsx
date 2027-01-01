import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { ArrowRight } from "@/components/icons";
import BackLink from "@/components/BackLink";
import BragScene from "./_night/BragScene";
import { Contents, Thread } from "./_night/Contents";
import { NightProvider } from "./_night/NightContext";
import OmahaScene from "./_night/OmahaScene";
import PhoneScene from "./_night/PhoneScene";
import RanksScene from "./_night/RanksScene";
import SettleScene from "./_night/SettleScene";
import TableScene from "./_night/TableScene";
import { vars } from "./_night/vars";
import VoteScene from "./_night/VoteScene";
import s from "./_night/night.module.css";

// One made-up poker night, from the first vote to the leaderboard. Each part
// has a picture you can tap, a line or two of words, and the finer points
// folded away underneath. It's written for friends who've never opened the
// app, and as a reminder for regulars that a feature exists.
//
// Every claim here should match what the app actually does; if a feature
// changes, change the words here too, and the pictures in ./_night.

function Part({
  id,
  when,
  chip,
  title,
  children,
}: {
  id: string;
  when: string;
  chip: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={s.part}>
      <p className={s.when}>
        <i aria-hidden="true" className={s.chip} style={vars({ "--c": chip })} />
        {when}
      </p>
      {/* Takes the focus when you jump here from the contents. */}
      <h2 id={`${id}-title`} tabIndex={-1} className="outline-none">
        {title}
      </h2>
      {children}
    </section>
  );
}

function More({ about, points }: { about: string; points: string[] }) {
  return (
    <details>
      <summary>More about {about}</summary>
      <ul>
        {points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </details>
  );
}

function Go({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={s.link}>
      {children}
      <ArrowRight size={17} aria-hidden="true" />
    </Link>
  );
}

export default function HowItWorksPage() {
  return (
    <main className="flex-1 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(7,9,9,1)_60%)] px-4 py-5 md:min-h-0 md:overflow-auto">
      <div className={`${s.page} mx-auto max-w-[480px]`}>
        <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-5" />
        <h1>How it works</h1>
        <p className="mt-3 max-w-[36ch] text-(--dim)">
          One poker night, from the first vote to the final payment. Tap a card to jump to that part.
        </p>
        <Contents />

        <NightProvider>
          <div className={s.night}>
            <Thread />

            <Part id="vote" when="Tuesday" chip="#16a34a" title="Say you’re in">
              <p>
                Tap a night and answer Yes, Maybe or No. Not logged in? Tap first, and it’s saved once you’ve logged in.
              </p>
              <VoteScene />
              <p>Four Yeses for a night in the next week, and the app locks it in by itself the next morning.</p>
              <More
                about="voting"
                points={[
                  "Green means yes, yellow maybe and red no. An empty circle hasn’t answered.",
                  "Fridays and Saturdays are on offer, plus the night before a bank holiday. Vote on as many as you like.",
                  "Changed your mind? Tap another answer, or tap the same one again to clear it.",
                  "Can’t make a night that’s locked in? Change your answer and the host gets a message. Anyone who said maybe is asked if they can come.",
                  "Only one night a weekend gets locked in: the one with the most Yeses, or the later one if they’re level.",
                  "The host can also lock a night in or call it off. You’ll get a message either way if alerts are on.",
                ]}
              />
              <Go href="/games/poll">Vote on the next game</Go>
            </Part>

            <Part id="table" when="Friday, 7:30pm" chip="#FF6F61" title="At the table">
              <p>
                The host runs the game from their phone. Buy-ins, rebuys and busts are a tap each, so nobody has to do
                sums at the end.
              </p>
              <TableScene />
              <More
                about="the table"
                points={[
                  "Every tap goes in a log, so a slip can be fixed afterwards.",
                  "Your result is what you cashed out, minus what you put in.",
                  "Not sure who won a hand? The host taps in the cards people have shown, and the app names the winner and says why. The best one can be saved as Hand of the Night.",
                  "Not in the mood for money? The host can run a points night: everyone gets the same chips, and where you finish is worth league points.",
                  "Brought a mate? The host can add them as a guest for the night.",
                  "The clock can go on the TV, so the whole table can see the blinds.",
                  "When the host ends the game, the last screen names the winner, and everyone can react with an emoji.",
                ]}
              />
              <Go href="/games">See past games</Go>
            </Part>

            <Part id="phone" when="Friday, 9pm" chip="#E8C98F" title="Your phone at the table">
              <p>
                Open the live game on your own phone. Look around as much as you like: only the host can change the
                game.
              </p>
              <PhoneScene />
              <More
                about="your phone"
                points={[
                  "Watch shows rebuys, busts and the clock as they happen.",
                  "If you’re playing, you can send the host your chip count. The host counts them too, and it only goes through if you both get the same.",
                  "The Hand Helper keeps your cards on your own phone. They’re never saved or sent.",
                  "If you’re playing, you can add a side bet for fun. There’s no money in it, just bragging rights.",
                ]}
              />
            </Part>

            {/* Linked to from the live table and the watch page: keep the id. */}
            <Part id="omaha-rules" when="The one that causes arguments" chip="#d97706" title="Omaha in a minute">
              <p>
                You get four cards of your own. Your hand is always{" "}
                <b className="text-(--ink)">two of yours and three from the table</b>. Never one, never three.
              </p>
              <OmahaScene />
              <More
                about="Omaha"
                points={[
                  "There are four rounds of betting: before any table cards, after the first three (the flop), after the fourth (the turn) and after the fifth (the river).",
                  "Your four cards are yours alone. The five on the table are everyone’s.",
                  "Hold’em is the one with two cards each, where you can use any five.",
                ]}
              />
            </Part>

            <Part id="ranks" when="Keep this one handy" chip="#7c3aed" title="What beats what">
              <p>
                The higher up the list, the better. If two people have the same kind of hand, the bigger cards win. An
                exact tie splits the pot.
              </p>
              <RanksScene />
            </Part>

            <Part id="settle" when="Friday, midnight" chip="#16a34a" title="Settle up">
              <p>
                Everyone gets one number: what you took out, minus what you put in, minus your share of the food. You
                only ever pay the host, or get paid by them.
              </p>
              <SettleScene />
              <More
                about="paying"
                points={[
                  "If the host has added Monzo or PayPal, a button opens the right payment with the amount filled in.",
                  "Owe for one night and owed for another? The host can settle just the difference.",
                  "The host ticks you off as Paid, and everyone can see who’s settled up.",
                  "The Me page adds up every night into one line.",
                ]}
              />
              <Go href="/account#balance">Check your balance</Go>
            </Part>

            <Part id="brag" when="Saturday" chip="#E8C98F" title="Brag about it">
              <p>
                Every game feeds the leaderboards, your profile, your badges and the yearly awards night. Nobody types
                anything in twice.
              </p>
              <BragScene />
              <More
                about="the leaderboards"
                points={[
                  "A win is any night you finish with more than you put in. Food doesn’t count.",
                  "Some boards go by averages, so you need 3 nights before you appear.",
                  "Each quarter is a season with its own champion, who needs at least 2 nights.",
                  "Rivals puts any two players head to head.",
                ]}
              />
              <Go href="/leaderboards">See the real leaderboards</Go>
            </Part>
          </div>
        </NightProvider>

        <section aria-labelledby="tips-title" className="pb-8 pt-10">
          <h2 id="tips-title">Three things worth doing</h2>
          <h3 className="mt-5">Put it on your home screen</h3>
          <p className="mt-1 text-(--dim)">It then opens like any other app.</p>
          <Go href="/install">Steps for iPhone and Android</Go>
          <h3 className="mt-4">Turn on alerts</h3>
          <p className="mt-1 text-(--dim)">That’s how you hear a game is on, or off.</p>
          <Go href="/account#notifications">Go to alerts</Go>
          <h3 className="mt-4">Spotted something wrong?</h3>
          <p className="mt-1 text-(--dim)">Tell the host, or tap Send Feedback in the menu.</p>
        </section>
      </div>
    </main>
  );
}
