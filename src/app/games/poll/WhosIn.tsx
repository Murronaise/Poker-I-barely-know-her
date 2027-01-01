// "Who's in?": the nights the group would really play (first or last of a month, or every week), one weekend at a
// time and a tap between its days. Everyone's answer, and the bolt for yours. Display only: PollsCalendarClient
// does the saving, and a tap on a face hands the night back to it to open who said what.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, HelpCircle, Lock, Star, X } from "@/components/icons";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import { formatStartTime, todayUk } from "@/lib/format";
import { frontRunners, playableWeekends, type PlayableWeekend } from "@/lib/playable-weekends";
import type { OptionTally, PollOption, PollWithDetails, RsvpResponse } from "@/lib/polls";
import AnswerBolt from "./AnswerBolt";
import { weekendLine } from "./next-nights-wording";
import css from "./polls.module.css";

type UserMap = Record<string, { player_name: string; avatar_url: string | null }>;
type Says = RsvpResponse | "none";

const SAID: Record<Says, { word: string; colour: string }> = {
  yes: { word: "In", colour: "text-[#7DFF62]" },
  maybe: { word: "Maybe", colour: "text-[#FF9F2E]" },
  no: { word: "Out", colour: "text-[#FF6F61]" },
  none: { word: "No reply", colour: "text-[#C9C4B8]" },
};
const MINE = { yes: { icon: Check, text: "you're in" }, maybe: { icon: HelpCircle, text: "you said maybe" }, no: { icon: X, text: "you're out" } } as const;
/** Any more than this and the bolt's pushed off the screen, so the last who haven't replied are only counted. */
const MOST_FACES = 16;

const dateOf = (iso: string) => new Date(iso + "T00:00:00");

/** Everyone who's answered, then everyone with a login who hasn't. */
function everyone(tally: OptionTally | undefined, users: UserMap) {
  const said = (["yes", "maybe", "no"] as const).flatMap((says) => (tally?.voters[says] ?? []).map((id) => ({ id, says: says as Says })));
  const answered = new Set(said.map((p) => p.id));
  const quiet = Object.keys(users)
    .filter((id) => !answered.has(id))
    .sort((a, b) => users[a].player_name.localeCompare(users[b].player_name))
    .map((id) => ({ id, says: "none" as Says }));
  return [...said, ...quiet].map((p) => ({ ...p, ...(users[p.id] ?? { player_name: "Someone", avatar_url: null }) }));
}

export function WhosIn({
  poll, tallies, users, myUserId, confirmedDates, quorum, startOn, onOpenNight, onAnswer, children,
}: {
  poll: PollWithDetails;
  tallies: ReadonlyMap<string, OptionTally>;
  users: UserMap;
  myUserId?: string;
  confirmedDates: ReadonlySet<string>;
  quorum: number;
  /** The date a link asked for, if there was one. */
  startOn: string | null;
  onOpenNight: (option: PollOption) => void;
  onAnswer: (option: PollOption, response: RsvpResponse) => Promise<void>;
  /** What goes under the bolt, for the night on show and the rest of its weekend. */
  children: (night: PollOption, weekend: PlayableWeekend, mine: RsvpResponse | null) => ReactNode;
}) {
  const weekends = useMemo(() => playableWeekends(poll.options, todayUk()), [poll.options]);
  const [picked, setPicked] = useState<string | null>(null);
  const [from, setFrom] = useState(0);
  /** The faces have just been dragged along, so letting go of one isn't a tap on it. */
  const dragged = useRef(false);

  const nights = weekends.flatMap((w) => w.nights);
  const chosen = nights.find((n) => n.id === picked) ?? nights.find((n) => n.game_date === startOn);
  const at = chosen ? weekends.findIndex((w) => w.nights.includes(chosen)) : 0;
  const weekend = weekends[at];

  // The dates are a strip with a weekend to a screen. It's brought to the one on show, and sliding it picks another.
  const strip = useRef<HTMLDivElement>(null);
  /** The weekend the strip's being moved to by us, so the ones it passes aren't picked on the way. */
  const heading = useRef<number | null>(null);
  const settled = useRef(false);
  const touched = useRef(false);
  const resting = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const left = at * el.clientWidth;
    const smooth = settled.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    settled.current = true;
    if (Math.abs(el.scrollLeft - left) < 2) return;
    heading.current = at;
    el.scrollTo({ left, behavior: smooth ? "smooth" : "instant" });
  }, [at]);

  if (!weekend) return null;

  const confirmedIn = (w: PlayableWeekend) => w.nights.find((n) => confirmedDates.has(n.game_date)) ?? null;
  /** The night a weekend opens on: the one that's on, or the one most people can do. */
  const opensOn = (w: PlayableWeekend) => confirmedIn(w) ?? frontRunners(w.nights, tallies)[0] ?? w.nights[0];
  const night = chosen ?? opensOn(weekend);
  const show = (next: PollOption | undefined, way: number) => {
    if (!next) return;
    setFrom(way);
    setPicked(next.id);
  };
  /** Some phones leave a quick swipe resting between two weekends, so once it's still it's taken the rest of the way. */
  const rest = () => {
    clearTimeout(resting.current);
    resting.current = setTimeout(() => {
      const el = strip.current;
      if (!el || touched.current) return;
      const left = Math.round(el.scrollLeft / el.clientWidth) * el.clientWidth;
      if (Math.abs(el.scrollLeft - left) >= 2) el.scrollTo({ left, behavior: "smooth" });
    }, 140);
  };
  const slid = () => {
    rest();
    const el = strip.current!;
    const there = Math.round(el.scrollLeft / el.clientWidth);
    if (Math.abs(el.scrollLeft - there * el.clientWidth) >= 2) return;
    if (heading.current !== null) {
      if (there === heading.current) heading.current = null;
      return;
    }
    if (there !== at) show(opensOn(weekends[there]), there > at ? 1 : -1);
  };
  const turn = (way: 1 | -1) => weekends[at + way] && show(opensOn(weekends[at + way]), way);

  const myAnswer = (n: PollOption) => (myUserId ? (poll.rsvps.find((r) => r.poll_option_id === n.id && r.user_id === myUserId)?.response ?? null) : null);
  const mine = myAnswer(night);
  const people = everyone(tallies.get(night.id), users);
  const faces = people.slice(0, people.length > MOST_FACES ? MOST_FACES - 1 : MOST_FACES);
  const across = faces.length + (people.length > faces.length ? 1 : 0) > 9 ? 4 : 3;
  const down = Math.max(2, Math.ceil((faces.length + (people.length > faces.length ? 1 : 0)) / across));

  const confirmed = confirmedIn(weekend);
  const leaders = frontRunners(weekend.nights, tallies);
  const yes = tallies.get((confirmed ?? leaders[0])?.id ?? "")?.yes ?? 0;
  const month = weekend.monthLabel.split(" ")[0];

  return (
    <div className={css.scene}>
      <p className="px-5 pb-1 text-[15px] font-semibold text-[#C9C4B8]">
        {weekend.position ? `${weekend.position === "first" ? "First" : "Last"} weekend of ${month}` : `Week of ${Number(weekend.nights[0].game_date.slice(8))} ${month}`}
      </p>

      <div className={css.days}>
        <button type="button" onClick={() => turn(-1)} disabled={at === 0} aria-label="Earlier nights"><ChevronLeft size={24} aria-hidden="true" /></button>
        <div ref={strip} role="tablist" aria-label="Nights" onTouchStart={() => { touched.current = true; heading.current = null; }} onTouchEnd={() => { touched.current = false; rest(); }} onTouchCancel={() => { touched.current = false; rest(); }} onScroll={slid}>
          {weekends.map((w) => (
            <div key={w.nights[0].id} role="presentation" inert={w !== weekend}>
              {w.nights.map((n) => {
                const date = dateOf(n.game_date);
                const inFor = tallies.get(n.id)?.yes ?? 0;
                const on = confirmedDates.has(n.game_date);
                const my = myAnswer(n);
                const Mark = my && MINE[my].icon;
                const label = [
                  date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
                  formatStartTime(n.start_time),
                  inFor > 0 ? `${inFor} in` : "nobody in yet",
                  my && MINE[my].text,
                  on && "confirmed",
                  n.is_bank_holiday && "bank holiday weekend",
                ].filter(Boolean).join(", ");
                return (
                  <button key={n.id} type="button" role="tab" aria-selected={n === night} aria-label={label} className={css.day} onClick={() => show(n, nights.indexOf(n) > nights.indexOf(night) ? 1 : -1)}>
                    {w.nights.length > 3 ? date.toLocaleDateString("en-GB", { weekday: "short" }) : date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).replace(",", "")}
                    <small>{w.nights.length > 3 ? date.getDate() : formatStartTime(n.start_time)}</small>
                    <small>
                      {on && <Lock size={12} className="text-[#7DFF62]" aria-hidden="true" />}
                      {n.is_bank_holiday && <Star size={12} aria-hidden="true" />}
                      <span className={inFor >= quorum || on ? "text-[#7DFF62]" : undefined}>{inFor} in</span>
                      {Mark && <Mark size={13} strokeWidth={3} className={SAID[my].colour} aria-hidden="true" />}
                    </small>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <button type="button" onClick={() => turn(1)} disabled={at === weekends.length - 1} aria-label="Later nights"><ChevronRight size={24} aria-hidden="true" /></button>
      </div>

      <p className={`flex min-h-11 flex-wrap items-center justify-center gap-x-3 px-4 py-2 text-center text-[15px] font-semibold leading-snug ${confirmed && yes < quorum ? "text-[#FF9F2E]" : confirmed || yes >= quorum ? "text-[#7DFF62]" : "text-[#C9C4B8]"}`}>
        {weekendLine(confirmed, leaders, yes, quorum)}
        {night.is_bank_holiday && <span className="inline-flex items-center gap-1 text-[#C9C4B8]"><Star size={13} aria-hidden="true" />Bank holiday weekend</span>}
      </p>

      <div className="overflow-hidden">
        <motion.div
          key={night.id}
          initial={from ? { x: from * 70, opacity: 0 } : false}
          animate={{ x: 0, opacity: 1 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          drag="x"
          dragDirectionLock
          dragSnapToOrigin
          dragElastic={0.5}
          dragConstraints={{ left: 0, right: 0 }}
          onPointerDownCapture={() => { dragged.current = false; }}
          onDragStart={() => { dragged.current = true; }}
          onClickCapture={(e) => { if (dragged.current) e.stopPropagation(); }}
          onDragEnd={(_, { offset, velocity }) => {
            if (Math.abs(offset.x) < 60 && Math.abs(velocity.x) < 400) return;
            const way = offset.x < 0 ? 1 : -1;
            show(nights[nights.indexOf(night) + way], way);
          }}
          className={css.faces}
          style={{ "--across": across, "--down": down } as CSSProperties}
        >
          {faces.map((p) => (
            <Face key={p.id} person={p} me={p.id === myUserId} onTap={() => onOpenNight(night)} />
          ))}
          {people.length > faces.length && (
            <button type="button" className={css.face} data-says="none" onClick={() => onOpenNight(night)}>
              <span className={css.letter}>+{people.length - faces.length}</span>
              <span className="text-[#C9C4B8]">No reply</span>
            </button>
          )}
        </motion.div>
      </div>

      <AnswerBolt
        answer={mine}
        night={night.id}
        say={!myUserId ? "Slide it or tap a word, then log in to save it" : mine === "maybe" ? "Maybe isn't counted as in. Change it any time" : mine ? "Slide it along and let go, or tap a word" : "No answer yet. Slide it along and let go"}
        onAnswer={(response) => onAnswer(night, response)}
      />
      {children(night, weekend, mine)}
    </div>
  );
}

function Face({ person, me, onTap }: { person: { player_name: string; avatar_url: string | null; says: Says }; me: boolean; onTap: () => void }) {
  const { word, colour } = SAID[person.says];
  const name = me ? "You" : person.player_name;
  return (
    <button type="button" onClick={onTap} className={css.face} data-says={person.says} aria-label={`${name}, ${word.toLowerCase()}. See who's said what`}>
      {person.avatar_url ? (
        /* eslint-disable-next-line @next/next/no-img-element -- sized by the image helper below */
        <img {...optimizedAvatarSrc(person.avatar_url, 128)} alt="" draggable={false} />
      ) : (
        <span className={css.letter}>{person.player_name.charAt(0).toUpperCase()}</span>
      )}
      <span>
        <b>{name}</b>
        <i className={`not-italic ${colour}`}>{word}</i>
      </span>
    </button>
  );
}
