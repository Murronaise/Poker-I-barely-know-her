"use client";

import type { CSSProperties, ReactNode } from "react";
import { Picture, WORDS, photoSrc, spelled, type Photos } from "@/components/recap-story/slides";
import StoryPlayer, { useStoryNav, type Slide } from "@/components/recap-story/StoryPlayer";
import { formatCurrency } from "@/lib/format";
import { suitSymbol, type Suit } from "@/lib/poker-hand";
import type { HouseFacts, PlayedNight, WelcomeStory as Story } from "@/lib/welcome-story";
import { isLoss, isWin } from "@/lib/win-rule";
import WelcomeVote from "./WelcomeVote";
import { useWelcomeNights } from "./use-welcome-nights";
import styles from "./invite.module.css";

const MAX_CHIPS = 8;
const TALLEST_STACK = 14;

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
const on = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const fullDate = (iso: string) => on(iso, { day: "numeric", month: "long", year: "numeric" });
/** "£25", but "£81.50". */
const pounds = (n: number) => formatCurrency(n).replace(/\.00$/, "");
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const times = (n: number) => ["never", "once", "twice"][n] ?? `${WORDS[n] ?? n} times`;
const tone = (net: number) => (isWin(net) ? styles.win : isLoss(net) ? styles.loss : styles.level);

function Page({ art, children }: { art: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.page}>
      <div className={styles.art}>{art}</div>
      <div className={styles.say}>{children}</div>
    </div>
  );
}

/** A chip for one night: the date on it, the result underneath. */
function NightChip({ night, i }: { night: PlayedNight; i: number }) {
  const color = isWin(night.net) ? "#39ff14" : isLoss(night.net) ? "#ff5d68" : "#c4cad5";
  return (
    <li className={tone(night.net)} style={css({ "--i": i })}>
      <svg viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r="35" fill="#0d1218" stroke={color} strokeWidth="3" />
        <circle cx="38" cy="38" r="30" fill="none" stroke={color} strokeWidth="7" strokeDasharray="11.8 11.76" />
        <circle cx="38" cy="38" r="24" fill="#0d1218" stroke={color} strokeOpacity="0.5" />
        <g textAnchor="middle" fontWeight="900">
          <text x="38" y="36" fontSize="17" fill="#fff">{on(night.date, { day: "numeric" })}</text>
          <text x="38" y="50" fontSize="12" fill={color}>{on(night.date, { month: "short" }).slice(0, 3).toUpperCase()}</text>
        </g>
      </svg>
      <span className="sr-only">{fullDate(night.date)}: </span>
      {formatCurrency(night.net, true)}
    </li>
  );
}

function NightsPage({ story }: { story: Story }) {
  const { nights, ahead } = story;
  const shown = nights.slice(-MAX_CHIPS);
  const rows = shown.length > 4 ? 2 : 1;
  const first = fullDate(nights[0].date);
  const how =
    nights.length === 1
      ? isWin(nights[0].net) ? "and you finished up" : "and you're due a better one"
      : ahead === nights.length ? "You've finished up every time"
      : ahead === 0 ? "You haven't finished up yet, so you're due one"
      : `You've finished up on ${WORDS[ahead] ?? ahead} of them`;
  return (
    <Page
      art={
        <ul
          className={`${styles.chips} ${rows === 1 && shown.length > 2 ? styles.arch : ""}`}
          style={{ gridTemplateColumns: rows === 2 ? "repeat(4, auto)" : undefined, gridAutoFlow: rows === 2 ? "row" : undefined }}
        >
          {shown.map((n, i) => <NightChip key={n.id} night={n} i={i} />)}
        </ul>
      }
    >
      <p className={styles.count}>{nights.length}</p>
      <h2>{nights.length === 1 ? "night" : "nights"} at the table</h2>
      <p>{nights.length === 1 ? `It was ${first}, ${how}.` : `Your first was ${first}. ${how}.`}</p>
    </Page>
  );
}

function ChipStack({ chips, color }: { chips: number; color: string }) {
  const height = chips * 13 + 14;
  return (
    <svg width="96" height={height} viewBox={`0 0 96 ${height}`} aria-hidden="true">
      {Array.from({ length: chips }, (_, i) => {
        const x = [0, 2, -1, 1, -2][i % 5] + 4;
        const y = (chips - 1 - i) * 13 + 8;
        return (
          <g key={i} style={css({ "--i": i })}>
            <rect x={x} y={y} width="88" height="12" rx="4" fill={color} />
            {[10, 38, 66].map((at) => <rect key={at} x={x + at} y={y} width="12" height="12" fill="#fff" opacity="0.85" />)}
            <rect x={x} y={y + 8} width="88" height="4" rx="2" opacity="0.28" />
          </g>
        );
      })}
    </svg>
  );
}

function BestPage({ story }: { story: Story }) {
  const { best, nights } = story;
  const chip = Math.max(best.buyIn, best.cashOut) / TALLEST_STACK || 1;
  const chips = (n: number) => (n > 0 ? Math.max(1, Math.round(n / chip)) : 0);
  const amount = formatCurrency(best.net, true);
  const title = nights.length === 1 ? "Your first night" : isWin(best.net) ? "Your best night" : "Your closest yet";
  return (
    <Page
      art={
        <div className={styles.stacks}>
          <div><ChipStack chips={chips(best.buyIn)} color="#8b95a7" />{pounds(best.buyIn)} in</div>
          <div className={tone(best.net)}>
            <ChipStack chips={chips(best.cashOut)} color={isWin(best.net) ? "#39c21a" : "#d9535f"} />
            {pounds(best.cashOut)} out
          </div>
        </div>
      }
    >
      {/* Long amounts shrink to stay on one line. */}
      <p className={`${styles.amount} ${tone(best.net)}`} style={css({ "--fit": Math.min(1, 7 / amount.length) })}>{amount}</p>
      <h2>{title}</h2>
      <p>
        {fullDate(best.date)}. You put in {pounds(best.buyIn)} and left with {best.cashOut > 0 ? pounds(best.cashOut) : "nothing"}.
      </p>
    </Page>
  );
}

function RivalPage({ name, rival, photos }: { name: string; rival: NonNullable<Story["rival"]>; photos: Photos }) {
  const { opponent, ahead, behind, sharedGames } = rival;
  const side = (who: string, score: number, color: string, from: string) => (
    <div style={css({ "--c": color, "--from": from })}>
      <figure><Picture name={who} photos={photos} width={384} /></figure>
      <b>{score}</b>
    </div>
  );
  return (
    <Page art={<div className={styles.duel}>{side(name, ahead, "#39ff14", "-60px")}<span>VS</span>{side(opponent, behind, "#22d3ee", "60px")}</div>}>
      <h2>{opponent}&apos;s your closest rival</h2>
      <p>
        {capital(spelled(sharedGames, "night"))} together,{" "}
        {ahead === behind
          ? ahead === 0 ? "and there's nothing between you. One of you has to break it." : `and you've each finished ahead ${times(ahead)}. One of you has to break it.`
          : ahead > behind ? `and you're in front. ${opponent} will want that back.` : `and ${opponent}'s in front. Time to put that right.`}
      </p>
    </Page>
  );
}

const FOUR: [string, Suit][] = [["A", "s"], ["K", "h"], ["Q", "c"], ["J", "d"]];

/** For someone who's never played with us. */
function FirstTimePage({ house }: { house: HouseFacts }) {
  const { next } = useStoryNav();
  const { buyIn, place, weekday } = house;
  return (
    <Page
      art={
        <div className={styles.hand} aria-hidden="true">
          {FOUR.map(([rank, suit], i) => (
            <span key={rank} style={css({ "--n": i - 1.5, "--i": i, color: suit === "h" || suit === "d" ? "#c81e33" : "#10141b" })}>
              {rank}<i>{suitSymbol(suit)}</i>
            </span>
          ))}
        </div>
      }
    >
      <h2>First night with us?</h2>
      <ul>
        <li><b>Omaha.</b> You get four cards, and use two.</li>
        {buyIn !== null && <li><b>{pounds(buyIn)}</b> to sit down, most nights.</li>}
        {place && <li><b>{place}{weekday ? "," : "."}</b>{weekday && ` usually a ${weekday}.`}</li>}
      </ul>
      <button type="button" className={styles.button} onClick={next}>Pick your nights</button>
      {/* A full load, so the top bar notices they've logged in. */}
      <a href="/how-it-works" className={styles.quiet}>How the game works</a>
    </Page>
  );
}

/** The first thing a new player sees: their own story so far, then a vote. */
export default function WelcomeStory({
  name,
  story,
  house,
  photos,
  onClose,
}: {
  name: string;
  story: Story | null;
  house: HouseFacts;
  photos: Photos;
  onClose: () => void;
}) {
  const nights = useWelcomeNights();
  const slides: Slide[] = story
    ? [
        { id: "nights", ms: 7000, node: <NightsPage story={story} /> },
        { id: "best", ms: 7000, node: <BestPage story={story} /> },
        ...(story.rival
          ? [{ id: "rival", ms: 7500, photo: photoSrc(photos, story.rival.opponent, 384), node: <RivalPage name={name} rival={story.rival} photos={photos} /> }]
          : []),
      ]
    : [{ id: "first", ms: null, node: <FirstTimePage house={house} /> }];
  slides.push({ id: "vote", ms: null, node: <WelcomeVote state={nights} /> });

  const title = story ? `${name}'s story so far` : `Welcome, ${name}`;
  return <StoryPlayer title={title} label={title} slides={slides} onClose={onClose} />;
}
