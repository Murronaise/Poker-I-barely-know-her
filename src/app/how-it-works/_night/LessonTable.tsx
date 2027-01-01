"use client";

// One long card table with the lessons dealt onto it. The row you're looking at lights up and plays its clips. Tap a
// card and it comes up off the table and opens the lesson. The open lesson is the address's #, so links from the rest
// of the app can open one, and Back closes it.

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Check, Play, X } from "@/components/icons";
import { calm } from "./fx";
import { after, DEALT, LESSONS, type Lesson } from "./lessons";
import { vars } from "./vars";
import n from "./night.module.css";
import s from "./table.module.css";

const INDEX = "A 2 3 4 5 6 7 8 9 10 J Q K".split(" ");
/** Where things are on the 390 wide picture of the table. */
const TOPS = [526, 746, 966, 1227, 1488, 1749];
const LEAN = [-0.7, 0.5, 0.6, -0.5, -0.4, 0.8];
const HEADS = [
  { before: 1, at: 503, words: "For everyone" },
  { before: 7, at: 1204, words: "For the host" },
  { before: 9, at: 1465, words: "New to the game" },
  { before: 11, at: 1726, words: "Something extra" },
];
const spot = (i: number) =>
  i === 0
    ? { "--x": 27, "--y": 228, "--w": 336, "--h": 244, "--r": "0deg" }
    : { "--x": i % 2 ? 27 : 202, "--y": TOPS[(i - 1) >> 1], "--w": 161, "--h": 206, "--r": `${LEAN[i % 6]}deg` };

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

function Clip({ lesson }: { lesson: Lesson }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/vault/how/${lesson.clip}.webp`} alt="" draggable={false} loading="lazy" />
      <video src={`/vault/how/${lesson.clip}.mp4`} muted playsInline preload="none" tabIndex={-1} aria-hidden="true" />
    </>
  );
}

export default function LessonTable({ top, more, children }: { top: ReactNode; more: Record<string, ReactNode>; children: ReactNode }) {
  const table = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const id = useSyncExternalStore(listen, openNow, () => "");
  const watched = useSyncExternalStore(listen, watchedNow, () => "").split(" ");
  const lesson = LESSONS.find((l) => l.id === id);
  const seen = DEALT.filter((l) => watched.includes(l.id)).length;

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
      const nearest = box.getBoundingClientRect().top > -40 ? 0 : away.indexOf(Math.min(...away));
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
  }, []);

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
      <div ref={table} className={s.table}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/vault/how/felt.webp" alt="" draggable={false} className={s.felt} />
        <div className={s.top}>{top}</div>
        <p className={s.say}>
          Tap a card to see how it’s done.
          <small>{seen === 0 ? "13 short lessons" : seen === DEALT.length ? "You’ve watched all 13" : `${seen} of 13 watched`}</small>
        </p>
        {DEALT.map((l, i) => {
          const head = HEADS.find((h) => h.before === i);
          const done = watched.includes(l.id);
          return [
            head && <h2 key={head.words} className={s.head} style={vars({ "--y": head.at })}>{head.words}</h2>,
            <a key={l.id} href={`#${l.id}`} data-card={l.id} onClick={open} className={`${s.card} ${i ? "" : s.ace}`} style={vars({ ...spot(i), "--n": i })}>
              <span className={s.face}>
                <span className={s.clip}><Clip lesson={l} /></span>
                <span className={s.words}>
                  <i aria-hidden="true">{INDEX[i]}<u>{"♠\uFE0E"}</u></i>
                  <span>
                    <b>{l.title}</b>
                    <small>{done ? <><Check size={12} strokeWidth={4} aria-hidden="true" />Watched</> : l.who}</small>
                  </span>
                </span>
              </span>
            </a>,
          ];
        })}
      </div>
      <div onClickCapture={(e) => { if ((e.target as Element).closest('a[href^="#"]')) open(); }}>{children}</div>
      {lesson && <Open key={lesson.id} lesson={lesson} more={more[lesson.id]} onClose={close} onNext={() => {
            // In place of this one, so Back still goes to the table.
        window.location.replace(`#${after(lesson).id}`);
      }} />}
    </>
  );
}

function Open({ lesson, more, onClose, onNext }: { lesson: Lesson; more?: ReactNode; onClose: () => void; onNext: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const box = dialog.current!;
    const { overflow } = document.body.style;
    const clip = box.querySelector<HTMLElement>("[data-clip]")!;
    box.showModal();
    document.body.style.overflow = "hidden";
    play(clip.querySelector("video")!);
    // Up off the table: the clip starts where its card is lying.
    const from = document.querySelector(`[data-card="${lesson.id}"]`)?.getBoundingClientRect();
    if (from && !calm() && from.bottom > 0 && from.top < window.innerHeight) {
      const to = clip.getBoundingClientRect();
      clip.animate(
        [{ transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` }, { transform: "none" }],
        { duration: 440, easing: "cubic-bezier(.3,.1,.2,1)" },
      );
    }
    return () => {
      document.body.style.overflow = overflow;
      box.close();
    };
  }, [lesson.id]);

  return (
    <dialog ref={dialog} aria-labelledby="lesson-name" onCancel={(e) => { e.preventDefault(); onClose(); }} className={`${n.page} ${s.open}`}>
      <div className={s.sheet}>
        <div data-clip className={`${s.clip} ${s.big} ${lesson.clip === "night" ? s.wide : ""}`}>
          <Clip lesson={lesson} />
        </div>
        <button type="button" onClick={onClose} aria-label="Back to the cards" className={s.shut}><X size={22} aria-hidden="true" /></button>
        <div className={s.read}>
          <div className={s.title}>
            <h2 id="lesson-name">{lesson.title}</h2>
            <button type="button" onClick={() => play(dialog.current!.querySelector("video")!)} className={s.again}><Play size={16} aria-hidden="true" />Play again</button>
          </div>
          <ol>{lesson.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          {more}
          <button type="button" onClick={onNext} className={s.next}>Next: {after(lesson).title}</button>
        </div>
      </div>
    </dialog>
  );
}
