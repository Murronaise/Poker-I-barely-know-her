"use client";

import { useState } from "react";
import Link from "@/lib/groups/nav";
import TvCard from "@/components/host-tools/TvCard";
import TvPanel from "@/components/host-tools/TvPanel";
import { connectTv, spokenCard } from "@/components/host-tools/tv-api";
import cast from "@/components/host-tools/tv-cast.module.css";
import type { HostConnected, TvShow } from "@/lib/tv-types";
import TvMessage from "./TvMessage";
import TvScreen from "./TvScreen";
import styles from "./tv-code.module.css";

export const GONE = "Those five have gone. The TV's dealt new ones, so scan it again.";

export default function AskTv({ cards }: { cards: string }) {
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [connected, setConnected] = useState<HostConnected | null>(null);
  const [showing, setShowing] = useState<TvShow | null>(null);

  const yes = async () => {
    if (sending) return;
    setSending(true);
    setProblem(null);
    const reply = await connectTv(cards);
    if (reply.ok) return setConnected(reply.data);
    setSending(false);
    if (reply.status === 404) setGone(true);
    else setProblem(reply.error);
  };

  if (gone) return <TvMessage title={GONE} />;

  if (connected) {
    return (
      <TvScreen>
        <header className={cast.head}>
          <h1 className={styles.title}>Put it on the TV</h1>
          <Link href={showing?.show === "game" ? `/games/${encodeURIComponent(showing.id)}` : "/"} className={cast.done}>
            <span>Done</span>
          </Link>
        </header>
        <div className={styles.after}>
          <TvPanel connected={connected} onShowing={setShowing} />
        </div>
      </TvScreen>
    );
  }

  return (
    <TvScreen>
      <div className={styles.ask}>
        <h1>Is this<br />your TV?</h1>
        <p className={styles.under}>It should be showing these five cards.</p>
        {/* The two gaps share what's left, so the cards sit where the design has them. */}
        <i className={styles.above} />
        <div className={styles.fan} role="img" aria-label={[...cards].map(spokenCard).join(", ")}>
          {[...cards].map((rank) => (
            <span key={rank}>
              <TvCard rank={rank} />
            </span>
          ))}
        </div>
        <i className={styles.below} />
        <div className={styles.foot}>
          <p className={styles.warning}>Only say yes if you can see it. A connected TV shows names and money to whoever&rsquo;s in the room.</p>
          {problem && <p className={styles.problem} role="alert">{problem}</p>}
          <button type="button" className={styles.go} onClick={() => void yes()} aria-disabled={sending}>
            {sending ? "Connecting…" : problem ? "Try again" : "Yes, put it on"}
          </button>
          <Link href="/" className={styles.quiet}>No</Link>
        </div>
      </div>
    </TvScreen>
  );
}
