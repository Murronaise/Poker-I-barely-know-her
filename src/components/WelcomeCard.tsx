"use client";

import Row from "@/components/vault/Row";

type Props = {
  playerName: string;
  /** Where "Say if you can make the next game" goes — an in-page anchor on /account. */
  rsvpHref?: string;
  className?: string;
};

// First-run state for a signed-in player who has no games on record yet.
export default function WelcomeCard({ playerName, rsvpHref = "/games/poll", className = "" }: Props) {
  const actions = [
    { href: rsvpHref, label: "Say if you can make the next game", icon: "polls" },
    { href: "/install", label: "Install the app", icon: "phone" },
    { href: "/leaderboards", label: "See leaderboards", icon: "trophy" },
  ];
  return (
    <section
      aria-labelledby="welcome-heading"
      className={`rise-in ${className}`}
    >
      <h2 id="welcome-heading" className="mb-2 text-[22px] font-bold leading-tight [overflow-wrap:anywhere]">Welcome, {playerName}</h2>
      <p className="text-[15px] leading-snug text-[#C9C4B8]">
        This is the home game&apos;s tracker. It keeps every night, buy-in, cash-out and
        settlement in one place, so you can see your results, who owes who, and how you stack
        up on the leaderboards. Your stats and charts appear here after your first night.
      </p>
      <div className="mt-3">
        {actions.map((a) => <Row key={a.label} icon={a.icon} title={a.label} href={a.href} />)}
      </div>
    </section>
  );
}
