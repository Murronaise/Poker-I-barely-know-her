"use client";

// Everything under "Put it on the TV": the cards to tap, or "It's on the TV".
// Used by the sheet at the table and by the page behind the TV's QR code.

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import type { HostConnected, HostTv, TvShow } from "@/lib/tv-types";
import TvCards from "./TvCards";
import TvPicture from "./TvPicture";
import { forgetTv, listTvs } from "./tv-api";
import styles from "./tv-cast.module.css";

/** How often it asks again while a TV's on show, so "On now" and the picture stay true. */
const AGAIN_MS = 10_000;

type State = { tvs: HostTv[] | null; showing: TvShow | null };

export default function TvPanel({
  connected,
  onShowing,
}: {
  /** The TV that's just been connected, on the page behind the QR code. */
  connected?: HostConnected;
  onShowing?: (showing: TvShow | null) => void;
}) {
  const [{ tvs, showing }, setState] = useState<State>(
    connected ? { tvs: [connected.tv], showing: connected.showing } : { tvs: null, showing: null },
  );
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  // Goes up when the list is changed here, so an older answer can't undo it.
  const changes = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    const asked = changes.current;
    const reply = await listTvs();
    if (asked !== changes.current) return;
    if (reply.ok) {
      setProblem(null);
      setState({ tvs: reply.data.tvs, showing: reply.data.showing });
    } else {
      // Once there's something on screen, a missed beat is left alone.
      setProblem(reply.error);
    }
  }, []);

  const on = !!tvs?.length && !adding;
  const waiting = tvs === null;

  useEffect(() => {
    if (!waiting) return;
    const soon = setTimeout(() => void load(), 0);
    return () => clearTimeout(soon);
  }, [waiting, load]);

  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      await load();
      if (!stopped) timer = setTimeout(tick, AGAIN_MS);
    };
    timer = setTimeout(tick, AGAIN_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [on, load]);

  useEffect(() => onShowing?.(showing), [showing, onShowing]);

  // The cards go when it connects: take keyboards and screen readers to the news.
  const justConnected = useRef(!!connected);
  useEffect(() => {
    if (!on || !justConnected.current) return;
    justConnected.current = false;
    heading.current?.focus({ preventScroll: true });
  }, [on]);

  const connectedOne = (answer: HostConnected) => {
    changes.current += 1;
    justConnected.current = true;
    setState((was) => ({
      tvs: [answer.tv, ...(was.tvs ?? []).filter((tv) => tv.id !== answer.tv.id)],
      showing: answer.showing,
    }));
    setAdding(false);
    void load();
  };

  const forget = async (tv: HostTv) => {
    const sure = await askToConfirm({
      title: "Forget this TV?",
      body: `${tv.name} stops showing the game. To get it back, tap its new five cards.`,
      confirmLabel: "Forget it",
      cancelLabel: "Keep it",
      tone: "danger",
    });
    if (!sure) return;
    const reply = await forgetTv(tv.id);
    if (!reply.ok) return void toast.error(reply.error);
    changes.current += 1;
    setState((was) => ({ ...was, tvs: (was.tvs ?? []).filter((other) => other.id !== tv.id) }));
  };

  if (waiting) {
    // The cards, unseen, so the sheet is already the right height.
    return (
      <div className={styles.loading}>
        <div className={styles.unseen} inert>
          <TvCards still onConnected={connectedOne} />
        </div>
        <div className={styles.waiting} role={problem ? "alert" : "status"}>
          <p>{problem ?? "Looking for your TVs…"}</p>
          {problem && (
            <button type="button" className={styles.quiet} onClick={() => { setProblem(null); void load(); }}>
              Try again
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!on) return <TvCards onConnected={connectedOne} onBack={tvs.length ? () => setAdding(false) : undefined} />;

  return (
    <>
      <div className={`${styles.plate} ${styles.onIt}`}>
        <TvPicture showing={showing} />
        <h3 ref={heading} tabIndex={-1} className={styles.big}>It&rsquo;s on the TV</h3>
        <p>It follows every game from now on, and shows the next night in between.</p>
      </div>
      <div className={`${styles.plate} ${styles.onePress}`}>
        <p className={styles.step}>Make next time one press</p>
        <p className={styles.small}>Bookmark the page on the TV. It stays connected, so there are no cards to tap again.</p>
      </div>
      {tvs.map((tv) => (
        <div key={tv.id} className={`${styles.plate} ${styles.row}`}>
          <div>
            <p className={styles.name}>{tv.name}</p>
            <p className={`${styles.small} ${tv.on ? styles.onNow : ""}`}>{tv.seen}</p>
          </div>
          <button type="button" className={styles.forget} onClick={() => void forget(tv)}>Forget this TV</button>
        </div>
      ))}
      <button type="button" className={`${styles.quiet} ${styles.another}`} onClick={() => setAdding(true)}>Connect another TV</button>
    </>
  );
}
