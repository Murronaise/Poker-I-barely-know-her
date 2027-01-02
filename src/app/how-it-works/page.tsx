import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { ArrowRight, Brass } from "@/components/icons";
import BackLink from "@/components/BackLink";
import Row, { ROW, RowWords } from "@/components/vault/Row";
import LessonTable from "./_night/LessonTable";
import OmahaScene from "./_night/OmahaScene";
import RanksScene from "./_night/RanksScene";
import s from "./_night/night.module.css";

// Short guides in four groups, one suit each, dealt onto a card table. Each one is a film of it being done, a step and a line at a time.
// What's here is behind "More about this": the finer points, the Omaha questions and the list of hands.
// It's written for friends who've never opened the app, and as a reminder for regulars that a feature exists.
//
// Every claim here should match what the app actually does; if a feature changes, change the words here and in
// ./_night/films.json, and film the lesson again.

function Part({ head, children }: { head: string; children: ReactNode }) {
  return (
    <section className={s.part}>
      <p className={s.when}>{head}</p>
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

/** What's behind "More about this". */
const MORE: Record<string, ReactNode> = {
  vote: (
    <Part head="Good to know">
      <p>
        Say I’m in, Maybe or Can’t. Not logged in? Tap first, and it’s saved once you’ve logged in.
      </p>
      <p>Four people in for a night in the next week, and the app locks it in by itself the next morning.</p>
      <More
        about="voting"
        points={[
          "Everybody’s photo says In, Maybe, Out or No reply. Only the ones who are in are lit up.",
          "Fridays and Saturdays are on offer, plus the night before a bank holiday. Vote on as many as you like.",
          "Changed your mind? Tap another answer, or tap the same one again to clear it.",
          "Can’t make a night that’s locked in? Change your answer and the host gets a message. Anyone who said maybe is asked if they can come.",
          "Only one night a weekend gets locked in: the one with the most people in, or the later one if they’re level.",
          "The host can also lock a night in or call it off. You’ll get a message either way if alerts are on.",
        ]}
      />
      <Go href="/games/poll">Vote on the next game</Go>
    </Part>
  ),
  table: (
    <Part head="Good to know">
      <p>
        The host runs the game from their phone. Buy-ins, rebuys and busts are a tap each, so nobody has to do
        sums at the end.
      </p>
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
  ),
  phone: (
    <Part head="Good to know">
      <p>
        Open the live game on your own phone. Look around as much as you like: only the host can change the
        game.
      </p>
      <More
        about="your phone"
        points={[
          "Watch shows rebuys, busts and the clock as they happen.",
          "If you’re playing, you can send the host your chip count. The host counts them too, and it only goes through if you both get the same.",
          "The Hand helper keeps your cards on your own phone. They’re never saved or sent.",
          "If you’re playing, you can add a side bet for fun. There’s no money in it, just bragging rights.",
        ]}
      />
    </Part>
  ),
  "omaha-rules": (
    <Part head="The one that causes arguments">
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
  ),
  holdem: (
    <Part head="Good to know">
      <More
        about="Hold’em"
        points={[
          "There are four rounds of betting: once you have your two cards, after the first three on the table (the flop), after the fourth (the turn) and after the fifth (the river).",
          "You can use both your cards, just one, or neither.",
          "Omaha is the one with four cards each, where you have to use exactly two.",
        ]}
      />
    </Part>
  ),
  betting: (
    <Part head="Good to know">
      <More
        about="betting"
        points={[
          "The D is the dealer button. It moves round one place after every hand, so everybody takes a turn at the blinds.",
          "If everybody else folds, you win the pot there and then. You don’t have to show your cards.",
          "All in means putting in every chip you have left. You can’t be made to fold, but you can only win as much from each player as you put in.",
          "If you’re not sure, fold. It costs you nothing more.",
        ]}
      />
    </Part>
  ),
  "side-pots": (
    <Part head="Good to know">
      <More
        about="side pots"
        points={[
          "Tap Folded for anybody who put chips in and then threw their cards away. Their chips stay in the pots.",
          "If nobody matched the last bit of a bet, it goes straight back to whoever bet it.",
          "If two people tie, tap them both and it splits that pot between them.",
        ]}
      />
    </Part>
  ),
  ranks: (
    <Part head="Keep this one handy">
      <RanksScene />
    </Part>
  ),
  settle: (
    <Part head="Good to know">
      <p>
        Everyone gets one number: what you took out, minus what you put in, minus your share of the food. You
        only ever pay the host, or get paid by them.
      </p>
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
  ),
  brag: (
    <Part head="Good to know">
      <p>
        Every game feeds the leaderboards, your profile, your badges and the yearly awards night. Nobody types
        anything in twice.
      </p>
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
  ),
};

/** Opens a lesson from the list under the table. */
function Ask({ icon, lesson, children }: { icon: string; lesson: string; children: ReactNode }) {
  return (
    <a href={`#${lesson}`} className={ROW}>
      <Brass name={icon} size={30} />
      <RowWords title={children} />
    </a>
  );
}

export default function HowItWorksPage() {
  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto">
      <div className={`${s.page} mx-auto max-w-[480px]`}>
        <LessonTable
          more={MORE}
          top={
            <>
              <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-1" />
              <h1>How it works</h1>
            </>
          }
        >
          <section aria-labelledby="quick-title" className="px-4 pt-2">
            <h2 id="quick-title">Quick answers</h2>
            <div className="mt-2">
              <Ask icon="omaha" lesson="omaha-rules">Omaha rules</Ask>
              <Ask icon="holdem" lesson="holdem">Hold’em rules</Ask>
              <Ask icon="list" lesson="ranks">What beats what</Ask>
              <Row icon="wallet" title="Who do I pay?" href="/account#balance" />
            </div>
          </section>
        </LessonTable>

        <section aria-labelledby="tips-title" className="px-4 pb-8 pt-10">
          <h2 id="tips-title">Three things worth doing</h2>
          <h3 className="mt-5">Put it on your home screen</h3>
          <p className="mt-1 text-(--dim)">It then opens like any other app.</p>
          <Go href="/install">Steps for iPhone and Android</Go>
          <h3 className="mt-4">Turn on alerts</h3>
          <p className="mt-1 text-(--dim)">That’s how you hear a game is on, or off.</p>
          <Go href="/account#notifications">Go to alerts</Go>
          <h3 className="mt-4">Spotted something wrong?</h3>
          <p className="mt-1 text-(--dim)">Tell the host, or tap Send feedback in the menu.</p>
        </section>
      </div>
    </main>
  );
}
