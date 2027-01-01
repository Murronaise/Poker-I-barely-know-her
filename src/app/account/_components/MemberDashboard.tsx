// The top of Me: your card, what's waiting, the shelf, and your next game, money and form. Only how it's laid out:
// page.tsx works out and reads every value passed in.

import Link from "@/lib/groups/nav";
import { hostHere } from "@/lib/groups/settings";
import WelcomeCard from "@/components/WelcomeCard";
import AccountBalance from "@/components/AccountBalance";
import { FormCard } from "@/components/MeDashboard";
import NextGameVoteCard from "@/components/NextGameVoteCard";
import Row from "@/components/vault/Row";
import { Brass } from "@/components/icons";
import { gameDateKey } from "@/lib/format";
import { type HistoricalGame } from "@/lib/historical-games";
import type { MyBalance } from "@/lib/use-my-balance";
import { useIsAdmin } from "@/lib/use-is-admin";
import css from "./me.module.css";

type MemberDashboardProps = {
  unlinked: boolean;
  displayName: string;
  profileHref: string | null;
  gamesLoaded: boolean;
  sessionCount: number;
  firstRun: boolean;
  balance: MyBalance;
  games: HistoricalGame[];
  keys: string[] | null;
};

const GUTTER = "px-5";

export default function MemberDashboard({ unlinked, displayName, profileHref, gamesLoaded, sessionCount, firstRun, balance, games, keys }: MemberDashboardProps) {
  const isAdmin = useIsAdmin();
  const shelf = [
    { to: "/games", picture: "calendar", name: "Past nights", value: !gamesLoaded ? "" : sessionCount ? `${sessionCount} played` : "None yet" },
    ...(profileHref && !unlinked ? [{ to: profileHref, picture: "cup", name: "Trophies", value: "See yours" }] : []),
    { to: "/groups", picture: "plaque", name: "Your groups", value: "See them" },
  ];
  return (
    <>
      {unlinked && (
        <section aria-labelledby="unlinked-heading" className={`${GUTTER} flex items-start gap-4 pb-6`}>
          <Brass name="guest" size={34} />
          <div className="min-w-0">
            <h2 id="unlinked-heading" className="text-[19px] font-bold leading-tight text-[#FF9F2E]">Not linked to a player yet</h2>
            <p className="mt-1.5 text-[15px] leading-snug text-[#C9C4B8]">
              You&apos;re logged in, but there&apos;s no player called{" "}
              <span className="font-bold text-white">{displayName || "your name"}</span>{" "}
              on the roster, so there are no games to show. Ask {hostHere()} to add you as a player,
              or to rename your account if you already play under a different name.
            </p>
          </div>
        </section>
      )}

      {isAdmin && (
        <div className={`${GUTTER} pb-4`}>
          <Row icon="host" title="Host tools" detail="Money, people, nights and your group" end="Open" href="/admin" />
        </div>
      )}

      <div className={css.box}>
        <nav aria-label="Yours" className={css.shelf}>
          {shelf.map((s) => (
            <Link key={s.name} href={s.to}>
              {/* eslint-disable-next-line @next/next/no-img-element -- small, already the right size */}
              <img src={`/vault/obj/${s.picture}.webp`} alt="" draggable={false} />
              <b>{s.name}</b>
              <small>{s.value}</small>
            </Link>
          ))}
        </nav>
      </div>

      {!unlinked && (
        <div className={`${GUTTER} flex flex-col gap-8 pt-7`}>
          {firstRun && <WelcomeCard playerName={displayName} rsvpHref="#next-game" />}
          {/* When you owe money, that comes before the next game. */}
          <div className={!firstRun && balance.owes ? "order-2" : undefined}>
            <NextGameVoteCard id="next-game" playedThrough={gameDateKey(games[0]?.date)} keepWhenEmpty calendarFeed />
          </div>
          {!firstRun && (
            <div className={`flex flex-col gap-8 ${balance.owes ? "order-1" : ""}`}>
              <AccountBalance balance={balance} />
              <FormCard games={games} gamesLoaded={gamesLoaded} keys={keys} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
