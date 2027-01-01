"use client";

// The pages of the year's story. Each question is drawn on top of its answer, in two halves that slide apart.

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { ChevronRight, Play } from "@/components/icons";
import Link from "@/lib/groups/nav";
import { symbolHere } from "@/lib/groups/settings";
import { nameList } from "@/lib/winner-words";
import type { QuestionId, RecapStory, StoryQuestion, StoryYou } from "@/lib/recap-story";
import { Picture, type Photos } from "./slides";
import { useStoryNav } from "./StoryPlayer";
import YearChip, { ChipRing } from "./YearChip";
import css from "./year.module.css";

/** Each one's picture, then the colour of its question, its answer and its writing. */
const LOOKS: Record<QuestionId, [thing: string, question: string, answer: string, writing: string]> = {
  pots: ["piggy", "#4b1fa6", "#0a6535", "#c9ffb0"],
  points: ["plaque", "#434f5c", "#005b66", "#b3fff0"],
  turnout: ["pint", "#8a4300", "#173fae", "#ffd65c"],
  food: ["burger", "#8a1466", "#a33608", "#ffe08a"],
  worst: ["broom", "#173fae", "#8c1026", "#ffc2b8"],
  streak: ["lighter", "#005b66", "#8a1466", "#ffd08a"],
  best: ["bubbly", "#a33608", "#0a6535", "#c9ffb0"],
  wins: ["cup", "#8c1026", "#4b1fa6", "#ffd65c"],
  you: ["scales", "#0a6535", "#005b66", "#b3fff0"],
  second: ["second", "#4b1fa6", "#434f5c", "#e6effa"],
  top: ["crown", "#0b0c0e", "#865400", "#ffe7a0"],
};
const thingSrc = (id: QuestionId) => `/vault/story/${LOOKS[id][0]}.webp`;
const colours = ([, q, bg, k]: readonly string[]) => ({ "--q": q, "--bg": bg, "--k": k }) as CSSProperties;
const nth = (i: number) => ({ "--i": i }) as CSSProperties;
/** As big as fits on one line, in the page's own units. */
const fit = (text: string, most: number, least = 0) => ({ fontSize: `calc(${Math.max(least, Math.min(most, Math.floor(342 / (text.length * 0.6))))} * var(--u))` });

const Thing = ({ id }: { id: QuestionId }) => (
  // eslint-disable-next-line @next/next/no-img-element -- already the right size
  <img src={thingSrc(id)} alt="" draggable={false} className={css.thing} />
);

function Faces({ names, photos }: { names: string[]; photos: Photos }) {
  return (
    <div className={css.faces} aria-hidden="true">
      {names.map((name) => (
        <span key={name} className={css.face}>
          <ChipRing className={css.ring} />
          <span>
            <Picture name={name} photos={photos} width={256} />
          </span>
        </span>
      ))}
    </div>
  );
}

function Runs({ text, rows = 5 }: { text: string; rows?: number }) {
  const times = Math.max(4, Math.ceil(48 / text.length));
  return (
    <div className={css.runs} aria-hidden="true">
      <div>
        {Array.from({ length: rows }, (_, i) => (
          <p key={i}>
            {Array.from({ length: times }, (_, j) => (
              <span key={j}>{text}</span>
            ))}
          </p>
        ))}
      </div>
    </div>
  );
}

/** The figure, running up to where it ends. */
function Answer({ text, run }: { text: string; run: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    const parts = /^([^\d]*)([\d,]+)(.*)$/.exec(text);
    if (!run || !el || !parts) return;
    const to = Number(parts[2].replace(/,/g, ""));
    let from = 0;
    let frame = requestAnimationFrame(function tick(now) {
      from ||= now;
      const k = Math.min(1, Math.max(0, (now - from - 250) / 900));
      el.textContent = k >= 1 ? text : parts[1] + Math.round(to * (1 - (1 - k) ** 3)).toLocaleString("en-GB") + parts[3];
      if (k < 1) frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      el.textContent = text;
    };
  }, [text, run]);
  return (
    <strong ref={ref} className={css.answer} style={fit(text, 58)}>
      {text}
    </strong>
  );
}

function Chips({ on }: { on: boolean[] }) {
  return (
    <div className={`${css.chips} ${on.length > 12 ? css.many : ""}`} aria-hidden="true">
      {on.map((yes, i) => (
        <i key={i} className={yes ? css.on : undefined} style={nth(i)}>
          {yes && "\u2660\uFE0E"}
        </i>
      ))}
    </div>
  );
}

/** One question: asked first, then told. */
export function QuestionPage({ question: q, story, photos, onLeave }: { question: StoryQuestion; story: RecapStory; photos: Photos; onLeave: () => void }) {
  const { told, straight } = useStoryNav();
  const who = nameList(q.names);
  const mine = q.id === "you" ? story.yours.find((y) => y.name === q.names[0]) : undefined;
  const words = q.ask.split(" ");
  const longest = Math.max(...words.map((w) => w.length));
  const look: ReactNode = mine ? (
    <You you={mine} photos={photos} year={story.year} />
  ) : q.pots ? (
    <>
      <Runs text={symbolHere().repeat(3)} />
      <div className={css.pots} aria-hidden="true">
        <Thing id={q.id} />
        <div>
          {q.pots.map((pot, i, all) => (
            <i key={i} className={i === all.indexOf(Math.max(...all)) ? css.most : undefined} style={{ "--v": pot / Math.max(...all), "--i": i / all.length } as CSSProperties} />
          ))}
        </div>
      </div>
    </>
  ) : q.id === "top" ? (
    <>
      <div className={css.rays} aria-hidden="true" />
      <div className={css.falling} aria-hidden="true">
        {Array.from({ length: 22 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 91) % 100}%`, "--d": `${((i * 0.67) % 5).toFixed(2)}s`, "--s": `${18 + ((i * 7) % 22)}px` } as CSSProperties}>
            {"♠♥♣♦"[i % 4] + "\uFE0E"}
          </i>
        ))}
      </div>
      <div className={`${css.middle} ${css.top}`} aria-hidden="true">
        <div className={css.medal}>
          <ChipRing className={css.ring} />
          <span>
            <Picture name={q.names[0]} photos={photos} width={640} />
          </span>
          <div className={css.crown}>
            <Thing id={q.id} />
          </div>
        </div>
      </div>
    </>
  ) : ["turnout", "food", "streak", "points"].includes(q.id) ? (
    <>
      <div className={css.rays} aria-hidden="true" />
      <div className={`${css.middle} ${css.withFace}`}>
        <Thing id={q.id} />
        {q.chips && <Chips on={q.chips} />}
      </div>
    </>
  ) : (
    <>
      <Runs text={q.names[0]} />
      <div className={css.middle} aria-hidden="true">
        {q.names.slice(0, 2).map((name, i) => (
          <div key={name} className={css.card}>
            <span>
              <Picture name={name} photos={photos} width={828} />
            </span>
            {i === 0 && <Thing id={q.id} />}
          </div>
        ))}
      </div>
    </>
  );
  const withFaces = ["turnout", "food", "streak", "points"].includes(q.id);
  const half = (
    <div className={css.cut} aria-hidden="true">
      <ChipRing className={css.ring} />
      <p style={{ fontSize: `calc(${Math.min(92, Math.floor(342 / (longest * 0.565)))} * var(--u))` }}>
        {words.map((w, i) => (
          <span key={i} style={nth(i)}>
            {w}
            {i < words.length - 1 && "\u00a0"}
          </span>
        ))}
      </p>
    </div>
  );
  return (
    <div className={css.box}>
      <div className={`${css.page} ${told ? (straight ? "" : css.told) : css.asking}`} style={colours(LOOKS[q.id])}>
        <div className={css.in}>
          {look}
          <h2 className={css.asked}>{q.ask}</h2>
          <div className={css.words}>
            {withFaces && <Faces names={q.names} photos={photos} />}
            {who && (
              <b className={css.name} style={fit(mine ? "You" : who, 68, 30)}>
                {mine ? <span className="sr-only">You</span> : who}
              </b>
            )}
            <Answer text={q.answer} run={told && !straight} />
            <p>{q.line}</p>
            {q.night && (
              <Link href={`/games/history/${q.night}`} onClick={onLeave} className={css.pill}>
                See that night
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
        {half}
        {half}
      </div>
    </div>
  );
}

/** Your own running total, night by night. */
function You({ you, photos, year }: { you: StoryYou; photos: Photos; year: number }) {
  const v = [0, ...you.running];
  const high = Math.max(1, ...v);
  const low = Math.min(0, ...v);
  const x = (i: number) => 12 + (i / (v.length - 1)) * 318;
  const y = (n: number) => 14 + ((high - n) / (high - low)) * 150;
  return (
    <>
      <Runs text={String(year)} />
      <div className={css.mine} aria-hidden="true">
        <Faces names={[you.name]} photos={photos} />
        <Thing id="you" />
      </div>
      <svg viewBox="0 0 342 196" className={css.line} role="img" aria-label={`Your total from ${you.from} to ${you.to}`}>
        <path className={css.level} d={`M0 ${y(0)}H342`} />
        <path className={css.total} pathLength="1" d={`M${v.map((n, i) => `${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join("L")}`} />
        <circle cx={x(v.length - 1)} cy={y(v.at(-1)!)} r="8" />
        {you.from !== you.to && <text x="0" y="192">{you.from}</text>}
        <text x="342" y="192" textAnchor="end">{you.to}</text>
      </svg>
    </>
  );
}

const FRONT = colours(["", "#0a5c31", "#0a5c31", "#c9ffb0"]);

export function FrontPage({ story, photos, sums, onYear }: { story: RecapStory; photos: Photos; sums: string; onYear: (year: number) => void }) {
  const { next } = useStoryNav();
  return (
    <div className={css.box}>
      <div className={css.page} style={FRONT}>
        <div className={css.in}>
          <div className={css.cover}>
            <YearChip words={String(story.year)} names={story.players} photos={photos} />
          </div>
          <div className={`${css.words} ${css.front}`}>
            <h1>
              Your year at the table<span className="sr-only">, {story.year}</span>
            </h1>
            <p>{sums}</p>
            <button type="button" className={`${css.pill} ${css.go}`} onClick={next}>
              <Play size={20} aria-hidden="true" />
              Play {story.year}
            </button>
            {story.years.length > 1 && (
              <div className={css.years} role="group" aria-label="Year">
                {story.years.map((y) => (
                  <button key={y} type="button" aria-pressed={y === story.year} onClick={() => y !== story.year && onYear(y)}>
                    {y}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Everything on one page; each answer goes back to its own. */
export function LastPage({ story, questions, photos, share }: { story: RecapStory; questions: StoryQuestion[]; photos: Photos; share: ReactNode }) {
  const { go } = useStoryNav();
  const first = questions.find((q) => q.id === "top");
  const mine = questions.find((q) => q.id === "you");
  const rest = questions.filter((q) => q !== first && q !== mine);
  const who = (q: StoryQuestion) => (q.id === "you" ? "" : nameList(q.names).length > 16 ? `${q.names[0]} and ${q.names.length - 1} more` : nameList(q.names));
  const tile = (q: StoryQuestion, wide: boolean, across = wide) => (
    <button
      key={q.id}
      type="button"
      className={`${css.tile} ${across ? css.across : ""} ${wide ? css.wide : ""}`}
      data-long={(across ? 20 : 15) < who(q).length + q.answer.length || undefined}
      style={colours(LOOKS[q.id])}
      onClick={() => go(q.id)}
    >
      {wide && (
        <span aria-hidden="true">
          <Picture name={q.names[0]} photos={photos} width={256} />
        </span>
      )}
      <small>{q.label}</small>
      <b>
        {who(q) && `${who(q)} `}
        <em>{q.answer}</em>
      </b>
    </button>
  );
  return (
    <div className={css.box}>
      <div className={css.page} style={colours(["", "#0b0c0e", "#0b0c0e", "#c9ffb0"])}>
        <div className={css.in}>
          <h2 className={css.end}>{story.over ? `That was ${story.year}` : `${story.year} so far`}</h2>
          <div className={css.tiles}>
            {first && tile(first, true)}
            {/* The odd one out gets a line to itself. */}
            {rest.map((q, i) => tile(q, false, rest.length % 2 === 1 && i === rest.length - 1))}
            {mine && tile(mine, true)}
          </div>
          <div className={css.done}>
            {share}
            <button type="button" className={css.pill} onClick={() => go("front")}>
              Watch again
            </button>
            <Link href={`/recap/${story.year}`}>See the full recap</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

/** What a page needs fetched before it's turned to. */
export const pictureOf = (q: StoryQuestion) => thingSrc(q.id);
export const shareLook = `${css.pill} ${css.share}`;
