"use client";

// A lesson, told like a story: a phone doing it, and one line about what it's doing. Each step plays and then waits for
// you. It's all one film (public/vault/how/play), and films.json says where each step starts.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X } from "@/components/icons";
import { calm } from "./fx";
import { after, stepsOf, type Lesson as LessonCard } from "./lessons";
import n from "./night.module.css";
import s from "./lesson.module.css";

export default function Lesson({ lesson, more, onClose, onNext }: { lesson: LessonCard; more?: ReactNode; onClose: () => void; onNext: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const [at, setAt] = useState(0);
  const [state, setState] = useState<"playing" | "paused" | "done">(() => (calm() ? "done" : "playing"));
  const [reading, setReading] = useState(false);
  const steps = stepsOf(lesson);
  const { from, to, say } = steps[at];
  const last = at === steps.length - 1;

  const show = (step: number, always = false) => {
    const video = film.current!;
    const { from, to } = steps[step];
    setAt(step);
    // With animations switched off it shows how the step ends, and plays only if asked.
    if (calm() && !always) {
      video.pause();
      video.currentTime = Math.max(from, to - 0.3);
      setState("done");
      return;
    }
    // Straight on from the step before is one smooth film.
    if (Math.abs(video.currentTime - from) > 0.35) video.currentTime = from;
    setState("playing");
    video.play().catch(() => setState("paused")); // some phones won't on battery saver, until they're tapped
  };

  // Each step stops at its own end.
  useEffect(() => {
    if (state !== "playing") return;
    let frame = 0;
    const look = () => {
      const video = film.current;
      if (video && (video.ended || video.currentTime >= to - 0.06) && video.currentTime >= from - 0.35) {
        video.pause();
        setState("done");
      } else frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [state, from, to]);

  useEffect(() => {
    const box = dialog.current!;
    const { overflow } = document.body.style;
    const phone = box.querySelector<HTMLElement>("[data-phone]")!;
    box.showModal();
    box.focus(); // not its first button, which would draw a ring round the phone
    document.body.style.overflow = "hidden";
    // Up off the table: it starts where its card is lying.
    const card = document.querySelector(`[data-card="${lesson.id}"]`)?.getBoundingClientRect();
    if (card && !calm() && card.bottom > 0 && card.top < window.innerHeight) {
      const end = phone.getBoundingClientRect();
      phone.animate(
        [{ transform: `translate(${card.left + card.width / 2 - end.left - end.width / 2}px, ${card.top + card.height / 2 - end.top - end.height / 2}px) scale(${card.width / end.width / 1.4}) rotate(-2deg)`, opacity: 0.4 }, { opacity: 1, offset: 0.4 }, { transform: "none" }],
        { duration: 460, easing: "cubic-bezier(.3,.1,.2,1)" },
      );
    }
    const video = film.current!;
    if (calm()) video.currentTime = Math.max(0, stepsOf(lesson)[0].to - 0.3);
    else video.play().catch(() => setState("paused"));
    return () => {
      document.body.style.overflow = overflow;
      box.close();
    };
  }, [lesson]);

  const back = () => {
    if (at < 2) dialog.current!.focus(); // Back is about to switch off, and the arrow keys need something to land on
    show(Math.max(0, at - 1));
  };
  const next = () => (last ? onNext() : show(at + 1));
  const press = () => {
    if (state === "playing") {
      film.current!.pause();
      setState("paused");
    } else if (state === "paused") {
      setState("playing");
      film.current!.play().catch(() => setState("paused"));
    } else {
      film.current!.currentTime = from;
      show(at, true);
    }
  };
  const does = state === "playing" ? "Pause" : state === "paused" ? "Play" : "Play this step again";
  const Icon = state === "playing" ? Pause : state === "paused" ? Play : RotateCcw;

  const read = (on: boolean) => {
    if (on && state === "playing") press();
    setReading(on);
    if (!on) dialog.current!.focus();
  };

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="lesson-name"
      onCancel={(e) => { e.preventDefault(); if (reading) read(false); else onClose(); }}
      onKeyDown={(e) => {
        if (reading || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        e.preventDefault();
        if (e.key === "ArrowLeft") back();
        else next();
      }}
      className={`${n.page} ${s.open}`}
    >
      <div className={s.stage} inert={reading}>
        <button type="button" onClick={press} aria-label={does} className={s.screen}>
          <span data-phone className={s.phone}>
            <video ref={film} src={`/vault/how/play/${lesson.clip}.mp4`} poster={`/vault/how/play/${lesson.clip}.webp`} muted playsInline preload="auto" tabIndex={-1} aria-hidden="true" />
          </span>
        </button>
        <div className={s.bars} aria-hidden="true">
          {steps.map((step, i) => <i key={step.say} data-on={i < at || (i === at && state === "done") || undefined} data-now={i === at || undefined} />)}
        </div>
        <div className={s.about}>
          <h2 id="lesson-name">{lesson.title}</h2>
          <span>{at + 1} of {steps.length}</span>
        </div>
        <p className={s.say} aria-live="polite">{say}</p>
        <div className={s.keys}>
          <button type="button" onClick={back} disabled={at === 0} aria-label="Back a step"><ChevronLeft size={24} aria-hidden="true" /></button>
          <button type="button" onClick={press} aria-label={does}><Icon size={16} className={s.sign} aria-hidden="true" /></button>
          <button type="button" onClick={next} data-go data-ready={state === "done" || undefined}>
            <span>{last ? after(lesson).title : "Next"}</span>
            <ChevronRight size={22} aria-hidden="true" />
          </button>
        </div>
        <button type="button" onClick={() => read(true)} className={s.more}>{more ? "More about this" : "Read the steps"}</button>
      </div>
      <button type="button" onClick={onClose} aria-label="Back to the cards" className={s.shut}><X size={22} aria-hidden="true" /></button>
      {reading && (
        <div className={s.read}>
          <button type="button" autoFocus onClick={() => read(false)} className={s.return}><ChevronLeft size={20} aria-hidden="true" />Back to the film</button>
          <h2>{lesson.title}</h2>
          <ol>{steps.map((step) => <li key={step.say}>{step.say}</li>)}</ol>
          {more}
        </div>
      )}
    </dialog>
  );
}
