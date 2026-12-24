"use client";

// The standings, replayed night by night: everyone slides up and down the table
// as the totals change. It opens over the whole screen from the Rich List and
// plays by itself. Tap a night along the bottom to jump to it.

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw, X } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { medalFor } from "@/components/RankMedal";
import { formatMoneyPence } from "@/lib/money";
import { replayFrames, replayScale, replayStepMs, type ReplayNight, type ReplayRow } from "@/lib/standings-replay";

/** The button on the Rich List. There's nothing to replay until a second night. */
export default function StandingsReplayButton({ nights, label, avatarMap }: Omit<ReplayProps, "onClose">) {
  const [open, setOpen] = useState(false);
  if (nights.length < 2) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group mb-4 flex min-h-14 w-full shrink-0 items-center gap-3 rounded-2xl border border-[#39FF14]/35 bg-[linear-gradient(100deg,rgba(57,255,20,0.16),rgba(34,211,238,0.07)_60%,rgba(255,255,255,0.03))] px-3.5 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.1),0_10px_30px_rgba(0,0,0,0.3)] transition-colors hover:border-[#39FF14]/70"
      >
        <span aria-hidden="true" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#39FF14] text-black shadow-[0_0_18px_rgba(57,255,20,0.45)] transition-transform group-hover:scale-105">
          <Play size={16} className="ml-0.5 fill-black" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-black leading-tight text-white">Watch it unfold</span>
          <span className="block text-sm text-white/65">The table, night by night. {nights.length} nights.</span>
        </span>
      </button>
      {open && createPortal(<Replay nights={nights} label={label} avatarMap={avatarMap} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

type ReplayProps = {
  /** Oldest first. */
  nights: ReplayNight[];
  /** "All time", or the season. */
  label: string;
  avatarMap: Record<string, string | null | undefined>;
  onClose: () => void;
};

function Replay({ nights, label, avatarMap, onClose }: ReplayProps) {
  const still = !!useReducedMotion();
  const frames = useMemo(() => replayFrames(nights), [nights]);
  const { low, high } = useMemo(() => replayScale(frames), [frames]);
  const last = frames.length - 1;
  const everyone = frames[last].rows.length;
  // With reduced motion it waits on the first night, to be stepped through.
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(!still);
  const closeRef = useRef<HTMLButtonElement>(null);
  const nightsRef = useRef<HTMLDivElement>(null);
  const frame = frames[at];
  const step = replayStepMs(frames.length);
  const running = playing && at < last;
  const slide = still ? { duration: 0 } : { duration: Math.min(0.9, (step / 1000) * 0.6), ease: [0.3, 0.8, 0.25, 1] as const };

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setAt((i) => i + 1), step);
    return () => clearTimeout(t);
  }, [running, at, step]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      document.body.style.overflow = overflow;
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  const jump = (i: number) => {
    setPlaying(false);
    setAt(Math.max(0, Math.min(last, i)));
  };
  const playPause = () => {
    if (at === last) {
      setAt(0);
      setPlaying(true);
    } else setPlaying((p) => !p);
  };

  // Keep the lit night in view along the bottom.
  useEffect(() => {
    const row = nightsRef.current;
    const lit = row?.children[at] as HTMLElement | undefined;
    if (row && lit) row.scrollTo({ left: lit.offsetLeft - row.clientWidth / 2 + lit.clientWidth / 2, behavior: still ? "auto" : "smooth" });
  }, [at, still]);

  const buttonWords = at === last ? "Play it again" : playing ? "Pause" : "Play";

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="The standings, night by night"
      initial={still ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        else if (e.key === "ArrowRight") jump(at + 1);
        else if (e.key === "ArrowLeft") jump(at - 1);
        else if (e.key === "Tab") {
          // Keep a keyboard inside.
          const all = [...e.currentTarget.querySelectorAll<HTMLElement>("button")];
          const end = e.shiftKey ? all[0] : all.at(-1);
          if (document.activeElement === end) {
            e.preventDefault();
            (e.shiftKey ? all.at(-1) : all[0])?.focus();
          }
        }
      }}
      className="fixed inset-0 z-[100] flex flex-col bg-[#0E1117] bg-[radial-gradient(ellipse_at_50%_0%,rgba(57,255,20,0.13),transparent_55%),radial-gradient(ellipse_at_50%_110%,rgba(34,211,238,0.09),transparent_50%)] pt-[env(safe-area-inset-top)] text-[#FAFAFA]"
    >
      <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col px-4">
        <div className="flex shrink-0 items-start gap-3 pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black uppercase tracking-[0.14em] text-[#39FF14]">
              {label} · Night {at + 1} of {frames.length}
            </p>
            <p className="mt-1 text-[1.9rem] font-black leading-none tracking-tight tabular-nums md:text-4xl">{frame.date}</p>
            {/* Two lines kept, so a long one doesn't push the table down. */}
            <p aria-live="polite" className="mt-1.5 min-h-[2.6em] text-base font-bold leading-snug text-cyan-200 md:min-h-[1.4em]">
              <motion.span key={at} initial={still ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="block">
                {frame.headline}
              </motion.span>
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/65 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={22} />
          </button>
        </div>

        {/* Every lane is the same share of the height, so each player is moved by whole lanes. */}
        <ol
          className="relative my-1 min-h-0 flex-1"
          style={{ maxHeight: everyone * 66 }}
          aria-label={`Standings after ${frame.date}`}
        >
          <AnimatePresence initial={false}>
            {frame.rows.map((row) => (
              <motion.li
                key={row.player.toLowerCase()}
                initial={still ? false : { opacity: 0, y: `${everyone * 100}%` }}
                animate={{ opacity: 1, y: `${(row.rank - 1) * 100}%` }}
                exit={{ opacity: 0 }}
                transition={slide}
                className="absolute inset-x-0 top-0 flex items-center gap-2"
                style={{ height: `${100 / everyone}%`, zIndex: row.moved > 0 ? 2 : 1 }}
              >
                <Lane row={row} low={low} high={high} avatar={avatarMap[row.player]} still={still} slide={slide} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
      </div>

      <div className="shrink-0 border-t border-white/10 bg-black/35 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={playPause}
            aria-label={buttonWords}
            className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#39FF14] text-black shadow-[0_0_22px_rgba(57,255,20,0.4)] transition-transform active:scale-95"
          >
            {at === last ? <RotateCcw size={22} strokeWidth={2.6} /> : playing ? <Pause size={22} className="fill-black" /> : <Play size={22} className="ml-0.5 fill-black" />}
          </button>
          <div ref={nightsRef} className="relative flex min-w-0 flex-1 items-end gap-1.5 overflow-x-auto overscroll-x-contain py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {frames.map((f, i) => (
              <button
                key={f.id}
                type="button"
                onClick={() => jump(i)}
                aria-label={`After ${f.date}`}
                aria-current={i === at ? "step" : undefined}
                className={`relative h-12 shrink-0 overflow-hidden rounded-xl border px-2.5 text-xs font-bold tabular-nums transition-colors ${
                  i === at
                    ? "border-[#39FF14]/70 bg-[#39FF14]/15 text-[#39FF14]"
                    : i < at
                      ? "border-white/15 bg-white/10 text-white/80"
                      : "border-white/10 bg-white/[0.03] text-white/55"
                }`}
              >
                {f.date.replace(/ \d{4}$/, "")}
                <span className="block text-xs font-semibold opacity-70">{f.date.match(/\d{4}$/)?.[0]}</span>
                {/* Fills while this night is up. */}
                {i === at && running && (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: step / 1000, ease: "linear" }}
                    className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-[#39FF14]"
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function Lane({ row, low, high, avatar, still, slide }: {
  row: ReplayRow;
  low: number;
  high: number;
  avatar: string | null | undefined;
  still: boolean;
  slide: { duration: number };
}) {
  const span = high - low;
  const zero = ((0 - low) / span) * 100;
  const x = ((row.total - low) / span) * 100;
  const down = row.total < 0;
  const medal = medalFor(row.rank);
  const away = row.change === null;
  return (
    <>
      <span
        className="w-6 shrink-0 text-center text-lg font-black tabular-nums"
        style={{ color: medal?.fill ?? "rgba(255,255,255,0.55)", textShadow: medal ? `0 0 12px ${medal.glow}` : undefined }}
      >
        {row.rank}
      </span>
      <div className="w-[70px] shrink-0 md:w-28">
        <p className={`truncate text-[15px] font-black leading-tight md:text-lg ${away ? "text-white/60" : "text-white"}`}>{row.player}</p>
        <p className={`flex items-center text-xs font-bold tabular-nums ${away ? "text-white/55" : row.change! < 0 ? "text-red-300" : "text-[#7dff66]"}`}>
          {row.moved > 0 && <ChevronUp size={13} strokeWidth={3.5} aria-label={`up ${row.moved}`} className="-ml-0.5 shrink-0 text-[#39FF14]" />}
          {row.moved < 0 && <ChevronDown size={13} strokeWidth={3.5} aria-label={`down ${-row.moved}`} className="-ml-0.5 shrink-0 text-red-400" />}
          {away ? "Not there" : formatMoneyPence(row.change!, { signed: true })}
        </p>
      </div>
      <div aria-hidden="true" className="relative mx-[18px] min-w-0 flex-1 self-stretch">
        <span className="absolute -inset-x-[18px] top-1/2 -mt-[11px] h-[22px] rounded-full border border-white/[0.07] bg-black/35 shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)]" />
        <span className="absolute inset-y-0 w-px bg-white/20" style={{ left: `${zero}%` }} />
        <motion.span
          initial={false}
          animate={{ left: `${Math.min(zero, x)}%`, width: `${Math.abs(x - zero)}%` }}
          transition={slide}
          className="absolute top-1/2 -mt-[3px] h-1.5 rounded-full"
          style={{ background: down ? "linear-gradient(270deg,rgba(248,113,113,0.15),#f87171)" : "linear-gradient(90deg,rgba(57,255,20,0.15),#39FF14)" }}
        />
        <motion.span initial={false} animate={{ left: `${x}%` }} transition={slide} className="absolute top-1/2 -ml-[18px] -mt-[18px] h-9 w-9">
          <PlayerAvatar
            name={row.player}
            avatarUrl={avatar}
            size={36}
            className={`rounded-full border-2 ${down ? "border-red-400" : "border-[#39FF14]"} ${row.rank === 1 ? "!border-yellow-400 shadow-[0_0_16px_rgba(250,204,21,0.55)]" : ""}`}
          />
        </motion.span>
      </div>
      <span className={`w-[70px] shrink-0 text-right text-[15px] font-black tabular-nums md:w-24 md:text-lg ${down ? "text-red-400" : "text-[#39FF14]"}`}>
        <Rolling pence={row.total} ms={still ? 0 : slide.duration * 1000} />
      </span>
    </>
  );
}

/** Money that rolls from what it was to what it is. */
function Rolling({ pence, ms }: { pence: number; ms: number }) {
  const [shown, setShown] = useState(pence);
  const now = useRef(pence);
  useEffect(() => {
    const from = now.current;
    if (from === pence) return;
    let raf = 0;
    const began = performance.now();
    const tick = (t: number) => {
      const p = ms > 0 ? Math.min(1, Math.max(0, (t - began) / ms)) : 1;
      now.current = Math.round(from + (pence - from) * (1 - (1 - p) ** 3));
      setShown(now.current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pence, ms]);
  return (
    <>
      <span aria-hidden="true">{formatMoneyPence(shown, { signed: true })}</span>
      <span className="sr-only">{formatMoneyPence(pence, { signed: true })}</span>
    </>
  );
}
