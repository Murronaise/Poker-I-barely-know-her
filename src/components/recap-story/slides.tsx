import type { CSSProperties, ReactNode } from "react";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import type { Award, AwardId } from "@/lib/awards";
import { formatCurrency, ordinal } from "@/lib/format";
import { nameList } from "@/lib/night-result";
import type { RecapStory, StoryPlayer } from "@/lib/recap-story";
import Figure from "./figures";
import styles from "./story.module.css";

/** Lower-case player name -> photo URL; players without one are left out. */
export type Photos = Record<string, string>;

export const AWARD_COLOR: Record<AwardId, string> = {
  "most-rebuys": "#FF8A1F",
  "felt-collector": "#FF6467",
  "iron-man": "#5B9DFF",
  "luckiest-night": "#22D3EE",
  "comeback-kid": "#B98CFF",
  "most-improved": "#39FF14",
  "season-champion": "#39FF14",
  "quarter-champion": "#39FF14",
  "biggest-winner": "#FFC400",
};

const MAX_FACES = 14;
const MAX_LABELLED_NIGHTS = 8;

const css = (vars: Record<string, string | number>) => vars as CSSProperties;
/** Stagger order for the entrance animation. */
const at = (i: number) => css({ "--i": i });
const money = (n: number) => formatCurrency(n, true);
/** Whole pounds without the ".00", for the big totals. */
const pounds = (n: number) => formatCurrency(n).replace(/\.00$/, "");
export const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** "six nights", "12 nights". */
export const spelled = (n: number, one: string) => `${WORDS[n] ?? n} ${one}${n === 1 ? "" : "s"}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const netClass = (n: number) => (n > 0 ? styles.up : n < 0 ? styles.down : undefined);

/** The photo at `width` real pixels. optimizedAvatarSrc doubles the size it is
 *  given, and its plain `src` is the double-density copy of that. */
export function photoSrc(photos: Photos, name: string, width: number): string | null {
  const url = photos[name.toLowerCase()];
  return url ? optimizedAvatarSrc(url, width / 4).src : null;
}

/** A player's picture filling its parent; their initial when there isn't one. */
export function Picture({ name, photos, width }: { name: string; photos: Photos; width: number }) {
  const src = photoSrc(photos, name, width);
  if (!src) {
    return (
      <svg viewBox="0 0 100 100" className={styles.initial} aria-hidden="true">
        <text x="50" y="50" dy="0.36em" textAnchor="middle" fontSize="46" fontWeight="900" fill="#FAFAFA">
          {name.charAt(0).toUpperCase()}
        </text>
      </svg>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- already the optimised URL
  return <img src={src} alt="" draggable={false} />;
}

export function CoverSlide({ story, photos }: { story: RecapStory; photos: Photos }) {
  const faces = story.players.slice(0, MAX_FACES);
  const n = faces.length;
  // Nine faces fit around the table at a quarter of its width; more get smaller.
  const size = n === 1 ? 50 : Math.min(25, 225 / n);
  const radius = n === 1 ? 0 : 1;
  return (
    <>
      <div className={styles.coverGlow} />
      <div className={styles.fan} aria-hidden="true">
        {faces.map((p, i) => {
          const angle = (i / n) * 2 * Math.PI - Math.PI / 2;
          return (
            <div
              key={p.name}
              style={{
                ...at(i),
                width: `${size}%`,
                left: `${50 + radius * Math.cos(angle) * 37.5}%`,
                top: `${50 + radius * Math.sin(angle) * 37}%`,
              }}
            >
              <Picture name={p.name} photos={photos} width={256} />
            </div>
          );
        })}
      </div>
      <div className={styles.copy}>
        <h1 className={styles.year} style={at(4)}>{story.year}</h1>
        <p className={styles.headline} style={at(5)}>in Poker</p>
        <p className={styles.body} style={at(6)}>
          {capital(spelled(story.nights.length, "night"))}, {spelled(story.players.length, "player")}
          {story.awards.length > 0 && ` and ${spelled(story.awards.length, "award")} nobody asked for`}.
        </p>
      </div>
    </>
  );
}

export function MoneySlide({ story }: { story: RecapStory }) {
  const { nights, biggestPot, bestNight, worstNight } = story;
  const labelled = nights.length <= MAX_LABELLED_NIGHTS;
  const top = nights.indexOf(biggestPot);
  return (
    <>
      <div className={`${styles.stacks} ${labelled ? "" : styles.dense}`} aria-hidden="true">
        {nights.map((n, i) => (
          <div key={i} className={i === top ? styles.top1 : undefined} style={at(labelled ? i : i / 4)}>
            {labelled && <b>{pounds(n.pot)}</b>}
            <i style={css({ "--h": biggestPot.pot > 0 ? n.pot / biggestPot.pot : 0 })} />
            {labelled && <small>{n.date}</small>}
          </div>
        ))}
      </div>
      <div className={styles.copy}>
        <p className={`${styles.total} ${styles.up}`} style={at(0)}>{pounds(story.totalPot)}</p>
        <h2 className={styles.headline} style={at(1)}>crossed the table</h2>
        <dl className={styles.rows} style={at(2)}>
          <Row label={`Biggest pot, ${biggestPot.date}`}>{formatCurrency(biggestPot.pot)}</Row>
          {bestNight && (
            <Row label={`Best single night, ${bestNight.player}`} net={bestNight.net}>{money(bestNight.net)}</Row>
          )}
          {worstNight && (
            <Row label={`Worst single night, ${worstNight.player}`} net={worstNight.net}>{money(worstNight.net)}</Row>
          )}
          {story.totalFood > 0 && <Row label="Spent on food">{formatCurrency(story.totalFood)}</Row>}
        </dl>
      </div>
    </>
  );
}

function Row({ label, net = 0, children }: { label: string; net?: number; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={netClass(net)}>{children}</dd>
    </div>
  );
}

/** Points nights, told like an award. A shared lead names them all, with the first one's photo. */
export function PointsSlide({ points, photos }: { points: NonNullable<RecapStory["points"]>; photos: Photos }) {
  return (
    <AwardSlide
      photos={photos}
      color="#A78BFA"
      photoOf={points.best[0]}
      award={{
        title: "Played for pride",
        player: nameList(points.best),
        stat: `${points.wins} ${points.wins === 1 ? "win" : "wins"}${points.best.length > 1 ? " each" : ""}`,
        detail: `from ${spelled(points.nights, "points night")}`,
        figure: { kind: "count", on: points.wins, of: points.nights },
        quip: "Not a penny in it. Still not letting it go.",
      }}
    />
  );
}

export function AwardSlide({
  award,
  photos,
  color,
  photoOf = award.player,
}: {
  award: Pick<Award, "title" | "player" | "stat" | "detail" | "figure" | "quip">;
  photos: Photos;
  color: string;
  photoOf?: string;
}) {
  return (
    <div className={styles.award} style={css({ "--c": color })}>
      <div className={styles.photo}>
        <Picture name={photoOf} photos={photos} width={828} />
      </div>
      <div className={styles.tint} />
      <div className={styles.copy}>
        <p className={styles.awardTitle} style={at(0)}>{award.title}</p>
        <h2
          className={styles.name}
          // Long names shrink to stay on one line.
          style={css({ "--i": 1, "--fit": Math.min(1, 9 / award.player.length) })}
        >
          {award.player}
        </h2>
        <p className={styles.stat} style={at(2)}>{award.stat}</p>
        <p className={styles.sub} style={at(3)}>{award.detail}</p>
        <div className={styles.figure} style={at(4)}><Figure figure={award.figure} /></div>
        <p className={styles.quip} style={at(5)}>{award.quip}</p>
      </div>
      <div className={styles.tease} aria-hidden="true">
        <p className={styles.teaseTitle}>{award.title}</p>
        <p className={styles.teaseNext}>And it goes to…</p>
      </div>
    </div>
  );
}

export function YourYearSlide({ player, of, photos }: { player: StoryPlayer; of: number; photos: Photos }) {
  return (
    <>
      <div className={`${styles.photo} ${styles.photoShort}`}>
        <Picture name={player.name} photos={photos} width={828} />
      </div>
      <div className={`${styles.tint} ${styles.tintShort}`} />
      <div className={styles.copy}>
        <p className={styles.sub} style={at(0)}>Just for you</p>
        <h2 className={styles.headline} style={at(1)}>Your year, {player.name}</h2>
        <dl className={styles.rows} style={at(2)}>
          <Row label="Finished">{ordinal(player.rank)} of {of}</Row>
          <Row label="Over the year" net={player.net}>{money(player.net)}</Row>
          <Row label="Nights you came out ahead">{player.ahead} of {player.nights}</Row>
          {player.nights > 1 && (
            <>
              <Row label={`Best night, ${player.best.date}`} net={player.best.net}>{money(player.best.net)}</Row>
              <Row label={`Worst night, ${player.worst.date}`} net={player.worst.net}>{money(player.worst.net)}</Row>
            </>
          )}
        </dl>
      </div>
    </>
  );
}

const MEDALS = ["#FFC400", "#C8D0DC", "#E08A4F"];

export function PodiumSlide({ story, photos, children }: { story: RecapStory; photos: Photos; children: ReactNode }) {
  // Second, first, third, as on a real podium.
  const places = [1, 0, 2].filter((i) => i < story.players.length);
  return (
    <>
      <ol className={styles.podium}>
        {places.map((i) => {
          const p = story.players[i];
          return (
            <li key={p.name} data-place={i + 1} style={css({ "--m": MEDALS[i], "--i": 2 - i })}>
              <div className={styles.podiumFace}><Picture name={p.name} photos={photos} width={256} /></div>
              <p>{p.name}</p>
              <small className={netClass(p.net)}>{money(p.net)}</small>
              <span>{i + 1}</span>
            </li>
          );
        })}
      </ol>
      <div className={styles.copy}>
        <h2 className={styles.headline} style={at(9)}>
          {story.wrapped ? `That’s a wrap on ${story.year}` : `${story.year} so far`}
        </h2>
        <div className={styles.actions} style={at(10)}>{children}</div>
      </div>
    </>
  );
}
