"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import type { Photos } from "@/components/recap-story/slides";
import { openInSafari, useInstallEnvironment } from "@/lib/install-platform";
import type { HouseFacts, WelcomeStory as Story } from "@/lib/welcome-story";
import { CARD_BACK } from "./card-back";
import CourtCard from "./CourtCard";
import InviteScreen from "./InviteScreen";
import WelcomeStory from "./WelcomeStory";
import styles from "./invite.module.css";

/** A full load, so the top bar and the rest of the app notice they've logged in. */
const goTo = (home: string) => window.location.assign(home);

/** The face-down card, turning it over (which logs them in), then their story. */
export default function InviteFlow({
  code,
  name,
  teaser,
  photos,
  story,
  house,
  alreadyIn = false,
  home: known,
  welcome,
}: {
  code: string;
  name: string;
  /** "Your 4 nights are already on here." */
  teaser: string;
  photos: Photos;
  /** Null until they've played. */
  story: Story | null;
  house: HouseFacts;
  /** They've turned it over on this phone before, and have come back to it. */
  alreadyIn?: boolean;
  /** Their group's Home, if they're in it. Otherwise it's found out by turning the card over. */
  home: string;
  /** Whether there's a story to show them first. */
  welcome: boolean;
}) {
  const [home, setHome] = useState(known);
  const goHome = () => goTo(home);
  const [phase, setPhase] = useState<"down" | "turning" | "up" | "story">(alreadyIn ? "up" : "down");
  const [isNew, setIsNew] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const device = useInstallEnvironment();
  // WhatsApp and others can open links in a browser of their own, which Safari
  // and the home-screen app know nothing about. The link would be wasted there.
  const [stay, setStay] = useState(false);
  const wrongPlace = device === "ios-in-app" && !stay;

  const turnOver = async () => {
    if (phase !== "down") return;
    if (wrongPlace) {
      const opened = await openInSafari(`/in/${code}`);
      setProblem(opened ? null : "That didn't open. Tap the dots in the corner, then pick Safari.");
      return;
    }
    setPhase("turning");
    setProblem(null);
    try {
      const res = await askSite("/api/invites/use", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; isNew?: boolean; home?: string; error?: string } | null;
      if (res.ok && json?.ok) {
        setIsNew(json.isNew === true);
        if (json.home) setHome(json.home);
        setPhase("up");
        return;
      }
      // Used, run out, or somebody's logged in: the page itself says which.
      if (res.status >= 400 && res.status < 500) return window.location.reload();
      setProblem(json?.error ?? "That didn't work. Try again in a minute.");
    } catch {
      setProblem("There's no connection. Check your signal, then try again.");
    }
    setPhase("down");
  };

  if (phase === "story") return <WelcomeStory name={name} story={story} house={house} photos={photos} onClose={goHome} />;

  const up = phase === "up";
  const longest = Math.max(...name.split(" ").map((word) => word.length));
  return (
    <InviteScreen
      label={up ? `You're in, ${name}` : `${name}, you've been dealt in`}
      className={`${up ? styles.up : ""} ${phase === "turning" ? styles.turning : ""} ${alreadyIn ? styles.still : ""}`}
      card={
        // The button does the same, so this is only a bigger target.
        <div className={styles.table} aria-hidden="true" onClick={turnOver}>
          {/* eslint-disable @next/next/no-img-element -- drawings, not photos */}
          <img className={`${styles.back} ${styles.side} ${styles.left}`} src={CARD_BACK} alt="" draggable={false} />
          <img className={`${styles.back} ${styles.side} ${styles.right}`} src={CARD_BACK} alt="" draggable={false} />
          <div className={styles.seat}>
            <div className={styles.flipper}>
              <img className={styles.back} src={CARD_BACK} alt="" draggable={false} />
              <CourtCard name={name} photos={photos} />
            </div>
          </div>
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      }
    >
      {up ? (
        <div key="up" className={styles.after}>
          <h1 style={{ "--fit": Math.min(1, 9 / longest) } as React.CSSProperties}>
            {isNew ? `You're in, ${name}` : `Welcome back, ${name}`}
          </h1>
          <p>This {device === "desktop" ? "computer" : "phone"} will remember you.</p>
          {isNew && welcome ? (
            <button type="button" className={styles.button} onClick={() => setPhase("story")}>
              {story ? "See how you've done" : "Carry on"}
            </button>
          ) : (
            <button type="button" className={styles.button} onClick={goHome}>Go to Home</button>
          )}
          {alreadyIn && welcome && <button type="button" className={styles.quiet} onClick={goHome}>Go to Home</button>}
        </div>
      ) : (
        <div key="down">
          <h1 style={{ "--fit": Math.min(1, 10 / longest) } as React.CSSProperties}>{name}, you&apos;ve been dealt in</h1>
          <p>
            {teaser} {wrongPlace ? "Open it in Safari, so your phone remembers you." : "Turn your card over to come in."}
          </p>
          <button type="button" className={styles.button} onClick={turnOver} aria-disabled={phase === "turning"}>
            {wrongPlace ? "Open in Safari" : phase === "turning" ? "Turning it over…" : "Turn it over"}
          </button>
          {problem && <p className={`${styles.small} ${styles.problem}`} role="alert">{problem}</p>}
          {wrongPlace ? (
            <button type="button" className={styles.quiet} onClick={() => { setStay(true); setProblem(null); }}>Carry on here anyway</button>
          ) : !problem && (
            <p className={styles.small}>
              Just for you, and it only works once.
              <br />
              Not {name}? Let whoever sent it know.
            </p>
          )}
        </div>
      )}
    </InviteScreen>
  );
}
