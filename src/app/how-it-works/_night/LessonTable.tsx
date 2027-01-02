"use client";

// A card table with one suit of guides dealt onto it. Each suit is a group: tap another and its cards are dealt instead.
// The row you're looking at lights up and plays its clips. Tap a card and it comes up off the table and opens the lesson (Lesson.tsx). The open lesson is the address's #, so links from the rest
// of the app can open one, and Back closes it.

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Check } from "@/components/icons";
import Lesson from "./Lesson";
import { calm } from "./fx";
import { after, GROUPS, groupOf, LESSONS } from "./lessons";
import { vars } from "./vars";
import s from "./table.module.css";

const INDEX = "A 2 3 4 5 6 7 8 9 10 J Q K".split(" ");
/** As text, or some phones draw the suits as emoji. */
const AS_TEXT = "\uFE0E";
/** Where things are, on a table 390 wide. */
const ACE = { y: 292, h: 232 };
const ROW = { y: 544, h: 220 };
const LEAN = [-0.7, 0.5, 0.6, -0.5, -0.4, 0.8];
const spot = (i: number, of: number) =>
  i === 0
    ? { "--x": 27, "--y": ACE.y, "--w": 336, "--h": ACE.h, "--r": "0deg" }
    : {
        // An odd one out sits in the middle.
        "--x": i === of - 1 && i % 2 ? 114 : i % 2 ? 27 : 202,
        "--y": ROW.y + ((i - 1) >> 1) * ROW.h, "--w": 161, "--h": 206, "--r": `${LEAN[i % 6]}deg`,
      };
const tall = (of: number) => ROW.y + Math.ceil((of - 1) / 2) * ROW.h + 126;

const listen = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  window.addEventListener("popstate", changed);
  return () => {
    window.removeEventListener("hashchange", changed);
    window.removeEventListener("popstate", changed);
  };
};
const openNow = () => window.location.hash.slice(1);

/** The ones watched, kept on this phone: their names with a space between. */
const WATCHED = "how-watched";
const watchedNow = () => {
  try {
    return localStorage.getItem(WATCHED) ?? "";
  } catch {
    return ""; // private browsing
  }
};
const watch = (id: string) => {
  const before = watchedNow().split(" ").filter(Boolean);
  try {
    if (!before.includes(id)) localStorage.setItem(WATCHED, [...before, id].join(" "));
  } catch {
    // It only means no tick on the card.
  }
};

const saving = () => !!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/** Plays a clip twice through, then leaves it on its first picture: nothing in the app moves for ever. */
function play(video: HTMLVideoElement) {
  if (calm() || saving()) return;
  let times = 0;
  video.onended = () => {
    if (++times < 2) void video.play().catch(() => {});
    else delete video.dataset.on;
  };
  video.onplaying = () => { video.dataset.on = ""; };
  video.currentTime = 0;
  void video.play().catch(() => {});
}

export default function LessonTable({ top, more, children }: { top: ReactNode; more: Record<string, ReactNode>; children: ReactNode }) {
  const table = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const id = useSyncExternalStore(listen, openNow, () => "");
  const watched = useSyncExternalStore(listen, watchedNow, () => "").split(" ");
  const lesson = LESSONS.find((l) => l.id === id);
  const [picked, setPicked] = useState(GROUPS[0].id);
  // A link to a guide brings its own suit to the table, and that stays when the guide is closed.
  const linked = groupOf(id)?.id;
  const [last, setLast] = useState(linked);
  if (linked !== last) {
    setLast(linked);
    if (linked) setPicked(linked);
  }
  const group = groupOf(picked)!;
  const seenOf = (g: typeof group) => g.lessons.filter((l) => watched.includes(l.id)).length;

  // Light the row nearest the middle of the screen and play it. Everything else waits in the dark.
  useEffect(() => {
    const box = table.current!;
    const cards = [...box.querySelectorAll<HTMLElement>("[data-card]")];
    let lit = -1;
    let frame = 0;
    const look = () => {
      frame = 0;
      const middle = window.innerHeight * 0.46;
      const away = cards.map((card) => {
        const at = card.getBoundingClientRect();
        return Math.abs(at.top + at.height / 2 - middle);
      });
      const nearest = box.getBoundingClientRect().top > -120 ? 0 : away.indexOf(Math.min(...away));
      const row = Math.ceil(nearest / 2);
      if (row === lit) return;
      lit = row;
      cards.forEach((card, i) => {
        const near = Math.ceil(i / 2) === row;
        const video = card.querySelector("video")!;
        card.toggleAttribute("data-near", near);
        if (near) play(video);
        else video.pause();
      });
    };
    const soon = () => { frame ||= requestAnimationFrame(look); };
    const first = setTimeout(look, 700);
    // Capture: phones scroll the window, bigger screens scroll <main>.
    window.addEventListener("scroll", soon, { capture: true, passive: true });
    window.addEventListener("resize", soon);
    return () => {
      clearTimeout(first);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon, { capture: true });
      window.removeEventListener("resize", soon);
    };
  }, [picked]);

  const close = () => {
    watch(id);
    const card = table.current?.querySelector(`[data-card="${id}"]`);
    if (opened.current) window.history.back();
    else {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      window.dispatchEvent(new Event("hashchange"));
    }
    opened.current = false;
    // Put back down where it was.
    if (!calm()) card?.animate([{ transform: "translateY(-30px) scale(1.25) rotate(2deg)", zIndex: 5 }, { transform: "rotate(var(--r))", zIndex: 5 }], { duration: 420, easing: "cubic-bezier(.4,0,.6,1)" });
  };
  const open = () => { opened.current = true; };

  return (
    <>
      <div ref={table} className={s.table} style={vars({ "--tall": tall(group.lessons.length) })}>
        <i className={s.felt} aria-hidden="true" />
        <i className={s.foot} aria-hidden="true" />
        <div className={s.top}>{top}</div>
        <div role="group" aria-label="Pick a group of guides" className={s.suits}>
          {GROUPS.map((g) => (
            <button key={g.id} type="button" aria-pressed={g === group} onClick={() => setPicked(g.id)} data-red={g.suit === "♥" || g.suit === "♦" || undefined}>
              <i aria-hidden="true">{g.suit + AS_TEXT}</i>
              <span>
                <b>{g.title}</b>
                <small>{seenOf(g) ? `${seenOf(g)} of ${g.lessons.length} watched` : `${g.lessons.length} guides`}</small>
              </span>
            </button>
          ))}
        </div>
        <h2 className={s.head} aria-live="polite">{group.about}</h2>
        {group.lessons.map((l, i) => (
          <a key={l.id} href={`#${l.id}`} data-card={l.id} onClick={open} className={`${s.card} ${i ? "" : s.ace}`} style={vars({ ...spot(i, group.lessons.length), "--n": i })}>
            <span className={s.face}>
              <span className={s.clip}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/vault/how/${l.clip}.webp`} alt="" draggable={false} loading="lazy" />
                <video src={`/vault/how/${l.clip}.mp4`} muted playsInline preload="none" tabIndex={-1} aria-hidden="true" />
              </span>
              <span className={s.words} data-red={group.suit === "♥" || group.suit === "♦" || undefined}>
                <i aria-hidden="true">{INDEX[i]}<u>{group.suit + AS_TEXT}</u></i>
                <span>
                  <b>{l.title}</b>
                  <small>{watched.includes(l.id) ? <><Check size={12} strokeWidth={4} aria-hidden="true" />Watched</> : l.about}</small>
                </span>
              </span>
            </span>
          </a>
        ))}
      </div>
      <div onClickCapture={(e) => { if ((e.target as Element).closest('a[href^="#"]')) open(); }}>{children}</div>
      {lesson && <Lesson key={lesson.id} lesson={lesson} more={more[lesson.id]} onClose={close} onNext={() => {
            // In place of this one, so Back still goes to the table.
        window.location.replace(`#${after(lesson).id}`);
      }} />}
    </>
  );
}
