"use client";

import { plainError } from "@/lib/plain-error";
import { useState } from "react";
import { Check } from "@/components/icons";
import { toast } from "sonner";
import PlayerAvatar from "@/components/PlayerAvatar";
import { useStoryNav } from "@/components/recap-story/StoryPlayer";
import { whoWillBeTold } from "@/lib/rsvp-client";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { refreshNextGameSafely } from "@/lib/refresh-shared-data";
import type { WelcomeNight, WelcomeNights } from "./use-welcome-nights";
import styles from "./invite.module.css";

const MAX_FACES = 4;

const part = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
/** "Fri 25 and Sun 27 Dec" */
function named(nights: WelcomeNight[]): string {
  const dates = nights.map((n) => n.option.game_date);
  const month = (iso: string) => part(iso, { month: "short" });
  const words = dates.map((iso, i) => {
    const day = part(iso, { weekday: "short", day: "numeric" });
    // The month once at the end, unless the nights straddle two.
    return dates[i + 1] && month(dates[i + 1]) === month(iso) ? day : `${day} ${month(iso)}`;
  });
  return words.length < 2 ? (words[0] ?? "") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/** The last screen of the welcome: tap the nights that suit. */
export default function WelcomeVote({ state }: { state: WelcomeNights }) {
  const { close } = useStoryNav();
  const nights = state.status === "ready" ? state.nights : [];
  // Null until they've touched it, so nights they'd already said yes to show as ticked.
  const [touched, setTouched] = useState<ReadonlySet<string> | null>(null);
  const picked = touched ?? new Set(nights.filter((n) => n.mine?.response === "yes").map((n) => n.option.id));
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<"in" | "out" | null>(null);
  /** "Toby will be told.", if they've just pulled out of a locked-in night. */
  const [told, setTold] = useState<string | null>(null);

  if (state.status === "failed" || (state.status === "ready" && nights.length === 0)) {
    const failed = state.status === "failed";
    return (
      <div className={styles.page}>
        <div className={styles.say}>
          <h2>{failed ? "Nearly there" : "That's you all set"}</h2>
          <p>
            {failed
              ? "The next nights wouldn't load. You'll find them under Polls, where you can vote."
              : "There aren't any nights to vote on yet. They'll be under Polls when there are."}
          </p>
          <button type="button" className={styles.button} onClick={close}>Go to Home</button>
        </div>
      </div>
    );
  }

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setTouched(next);
  };

  const save = async (answer: "in" | "out") => {
    if (saving || state.status !== "ready") return;
    if (answer === "in" && picked.size === 0) {
      toast("Tap the nights you can do first.");
      return;
    }
    setSaving(true);
    try {
      const sb = createSupabaseBrowserClient();
      const saying = answer === "out" ? nights : nights.filter((n) => picked.has(n.option.id));
      const { error } = await sb.from("rsvps").upsert(
        saying.map((n) => ({
          poll_id: n.option.poll_id,
          poll_option_id: n.option.id,
          user_id: state.userId,
          response: answer === "out" ? "no" : "yes",
        })),
        { onConflict: "poll_option_id,user_id" },
      );
      if (error) throw error;
      // Nights they'd said yes to before, and aren't in for now.
      const undone = nights.filter((n) => n.mine?.response === "yes" && (answer === "out" || !picked.has(n.option.id)));
      if (answer === "in" && undone.length > 0) {
        const gone = await sb.from("rsvps").delete().eq("user_id", state.userId).in("poll_option_id", undone.map((n) => n.option.id));
        if (gone.error) throw gone.error;
      }
      void refreshNextGameSafely();
      setTold(await whoWillBeTold(sb, state.userId, undone.map((n) => n.option)));
      setDone(answer);
    } catch (err) {
      console.error("[welcome] couldn't save the vote", err);
      toast.error(plainError(err, "Couldn't save that. Check your signal, then try again."));
    } finally {
      setSaving(false);
    }
  };

  const shown = (n: WelcomeNight) => (done === "out" ? false : picked.has(n.option.id));
  return (
    <div className={styles.page}>
      <div className={styles.art}>
        <div className={`${styles.nights} ${state.status === "loading" ? styles.waiting : ""}`} role="group" aria-label="The next nights">
          {state.status === "loading"
            ? [0, 1, 2].map((i) => <div key={`wait-${i}`} className={styles.night} />)
            : nights.map((n, i) => {
                const iso = n.option.game_date;
                return (
                  <button
                    key={n.option.id}
                    type="button"
                    className={styles.night}
                    style={{ "--i": i } as React.CSSProperties}
                    aria-pressed={shown(n)}
                    aria-label={`${part(iso, { weekday: "long", day: "numeric", month: "long" })}${n.going.length > 0 ? `, ${n.going.map((p) => p.name).join(", ")} in` : ""}`}
                    disabled={done !== null}
                    onClick={() => toggle(n.option.id)}
                  >
                    {part(iso, { weekday: "short" })}
                    <b>{part(iso, { day: "numeric" })}</b>
                    {part(iso, { month: "short" })}
                    <span className={styles.faces}>
                      {n.going.slice(0, MAX_FACES).map((p) => (
                        <PlayerAvatar key={p.userId} name={p.name} avatarUrl={p.avatarUrl} size={27} />
                      ))}
                    </span>
                    {shown(n) && <span className={styles.tick}><Check size={18} strokeWidth={4} aria-hidden="true" /></span>}
                  </button>
                );
              })}
        </div>
      </div>
      {done ? (
        <div key="done" className={styles.say} role="status">
          <h2>{done === "in" ? `You're in for ${named(nights.filter(shown))}` : "Maybe the next one"}</h2>
          <p>
            {done === "in"
              ? "Home will say which night it's going to be. You can change your mind under Polls."
              : "You're down as out for these. You can change your mind under Polls."}
            {told && ` ${told}`}
          </p>
          <button type="button" className={styles.button} onClick={close}>Go to Home</button>
        </div>
      ) : (
        <div key="ask" className={styles.say}>
          <h2>Which nights can you do?</h2>
          <p>Tap the ones that suit. You can change your mind later.</p>
          <button type="button" className={styles.button} onClick={() => save("in")} aria-disabled={saving || picked.size === 0}>
            {saving ? "Saving…" : "Count me in"}
          </button>
          <button type="button" className={styles.quiet} onClick={() => save("out")}>None of these</button>
        </div>
      )}
    </div>
  );
}
