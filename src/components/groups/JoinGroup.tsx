"use client";

// Coming in by the link: the doors, which one's you, a login if you haven't
// one, and a wait if the name you've picked has played before.

import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing } from "@/components/icons";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getPushStatus, subscribeToPush } from "@/lib/web-push-client";
import type { AtTheDoor } from "@/lib/groups/joining-db";
import Link from "@/lib/groups/nav";
import { inGroup } from "@/lib/groups/address";
import { doorPicture, seatPicture } from "@/lib/groups/look";
import { whenTheyPlay, whoPlays } from "@/lib/groups/words";
import { validatePlayerName, PLAYER_NAME_MAX } from "@/lib/validation";
import { askApp } from "./ask";
import styles from "./groups.module.css";
import GroupCard, { BOX, GO, LEAD, PANEL, PLAIN, QUIET, SMALL, SMALL_GO, TITLE } from "./GroupCard";
import MakeLogin from "./MakeLogin";
import Stage, { WidePicture } from "./Stage";
import { Face } from "./StartGroup";
import { forgetMyGroups } from "./use-my-groups";

type Pick = { member?: string; name: string };
type Step = "door" | "names" | "login" | "waiting" | "refused";
type Joined = { in?: true; group?: string | null; waiting?: true; name?: string };

const ASK_EVERY_MS = 10_000;

export default function JoinGroup({ code, door, signedIn, waiting, straightIn }: {
  code: string;
  door: AtTheDoor;
  signedIn: boolean;
  waiting: { name: string; refused: boolean } | null;
  /** Back from logging in, so past the doors already. */
  straightIn: boolean;
}) {
  const [step, setStep] = useState<Step>(waiting ? (waiting.refused ? "refused" : "waiting") : straightIn ? "names" : "door");
  const [pick, setPick] = useState<Pick | null>(waiting ? { name: waiting.name } : null);
  const [loggedIn, setLoggedIn] = useState(signedIn);
  const [typing, setTyping] = useState<string | null>(null);
  const [wrong, setWrong] = useState("");
  const [busy, setBusy] = useState(false);
  const free = door.names.filter((n) => !n.taken);
  const backTo = `/join/${code}?in=1`;

  const go = (to: Step) => {
    setWrong("");
    setStep(to);
  };

  /** What went wrong, or null if they're in, or waiting. */
  const join = useCallback(async (who: Pick): Promise<string | null> => {
    const said = await askApp<Joined>("join", { code, ...who });
    if (!said.ok) {
      if (said.no === "refused") {
        setStep("refused");
        return null;
      }
      return said.error;
    }
    if (said.in) {
      forgetMyGroups();
      // A whole new page, so nothing's left over from another group.
      window.location.assign(inGroup(said.group ?? null, "/"));
      return null;
    }
    setPick({ ...who, name: said.name ?? who.name });
    setStep("waiting");
    return null;
  }, [code]);

  const choose = async (who: Pick) => {
    if (busy) return;
    setPick(who);
    setWrong("");
    if (!loggedIn) return go("login");
    setBusy(true);
    const problem = await join(who);
    setBusy(false);
    if (problem) setWrong(problem);
  };

  // The host's answer shows up by itself.
  const asking = useRef(false);
  useEffect(() => {
    if (step !== "waiting" || !pick) return;
    const look = async () => {
      if (asking.current || document.visibilityState !== "visible") return;
      asking.current = true;
      await join(pick);
      asking.current = false;
    };
    const every = setInterval(() => void look(), ASK_EVERY_MS);
    const back = () => void look();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(every);
      document.removeEventListener("visibilitychange", back);
    };
  }, [step, pick, join]);

  if (door.closing) {
    return (
      <Stage at="closing" colour={door.colour} wide={<Doors door={door} />} foot={<Link href="/" className={PLAIN}>Go to Home</Link>}>
        <GroupCard look={door} name={door.name} heading="h2" className="-mt-14"><p>This group is closing</p></GroupCard>
        <p className={`${LEAD} mt-4 text-center`}>Nobody new can join it now. Ask {door.host} if you think that&apos;s wrong.</p>
      </Stage>
    );
  }

  if (step === "door") {
    const names = [door.host, ...door.names.map((n) => n.name).filter((n) => n !== door.host)];
    return (
      <Stage
        at="door" colour={door.colour} wide={<Doors door={door} />}
        foot={<>
          <button type="button" onClick={() => go("names")} className={GO}>Come in</button>
          {!loggedIn && <a href={`/login?next=${encodeURIComponent(backTo)}`} className={QUIET}>I&apos;ve got a login already</a>}
        </>}
      >
        <div className="-mt-14">
          <h1 className="relative mb-2.5 text-center text-[17px] font-bold text-white [text-shadow:0_2px_10px_#000]">{door.host} has saved you a seat</h1>
          <GroupCard look={door} name={door.name} heading="h2"><p>{whenTheyPlay(door.days, door.weeks)}</p></GroupCard>
          <div className="mt-4 flex justify-center pl-2.5" aria-hidden="true">
            {names.slice(0, 7).map((n) => <Face key={n} name={n} className="-ml-2.5 !bg-[var(--f3)]" />)}
          </div>
          <p className={`${LEAD} mt-2 text-center`}>{names.length > 1 ? `${whoPlays(names)} play here` : `${door.host} plays here`}</p>
        </div>
      </Stage>
    );
  }

  if (step === "login" && pick) {
    return (
      <Stage at="login" colour={door.colour} glow back={() => go("names")}>
        <MakeLogin
          name={pick.name} backTo={backTo} go="Take my seat"
          done={() => (setLoggedIn(true), join(pick))}
          above={<>
            <div className={`${styles.place} mx-auto mt-5 w-[210px] !text-center`}>
              <span className="block text-[22px] font-bold leading-tight [overflow-wrap:anywhere]">{pick.name}</span>
              <span className="block text-[14.5px] leading-tight font-semibold text-[#3d4a41]">{door.name}</span>
            </div>
            <h1 className={`${TITLE} mt-5 text-center`}>Nearly there, {pick.name}</h1>
            <p className={`${LEAD} mt-1 text-center`}>So you can get back in on any phone.</p>
          </>}
        />
      </Stage>
    );
  }

  if (step === "waiting" && pick) return <Waiting code={code} door={door} name={pick.name} change={() => { setPick(null); go("names"); }} />;

  if (step === "refused") {
    return (
      <Stage at="refused" colour={door.colour} wide={<Seat door={door} name="?" />} foot={<button type="button" onClick={() => { setPick(null); go("names"); }} className={GO}>Pick another name</button>}>
        <div className="text-center">
          <h1 className={`${TITLE} mt-4`}>{door.host} doesn&apos;t think that&apos;s you</h1>
          <p className={`${LEAD} mt-1.5`}>If you tapped the wrong name, pick the right one. If it is you, have a word with {door.host}.</p>
        </div>
      </Stage>
    );
  }

  const typed = typing ?? "";
  const asNew = () => {
    const name = typed.trim();
    if (validatePlayerName(name)) return setWrong("Use 2 to 24 letters or numbers for your name.");
    // Somebody's sitting there already: say so before they make a login for it.
    if (door.names.some((n) => n.taken && n.name.toLowerCase() === name.toLowerCase())) return setWrong(`There's already a ${name} here. Add something to yours, like an initial.`);
    void choose({ name });
  };
  return (
    <Stage at="names" colour={door.colour} glow back={() => go("door")}>
      <h1 className={`${TITLE} mt-3`}>{free.length > 0 ? "Which one's you?" : "What do they call you?"}</h1>
      <p className={`${LEAD} mt-1`}>{free.length > 1 ? `${door.host} has set out a card for each of you.` : free.length === 1 ? `${door.host} has set out a card.` : "Everybody sees this name on the nights you play."}</p>
      <div className="mt-7 grid grid-cols-2 gap-x-3 gap-y-[21px]">
        {free.map((n) => (
          <button key={n.id} type="button" disabled={busy} onClick={() => void choose({ member: n.id, name: n.name })} className={styles.place}>
            <span className="block text-[19px] font-bold leading-tight [overflow-wrap:anywhere]">{n.name}</span>
            <span className="text-[14.5px] font-semibold text-[#3d4a41]">{n.played ? "Played before" : "New to the table"}</span>
          </button>
        ))}
        {free.length > 0 && typing === null && (
          <button type="button" onClick={() => { setWrong(""); setTyping(""); }} className={`${styles.place} ${styles.newcomer}`}>
            <span className="block text-[19px] font-bold ">+ I&apos;m new</span>
            <span className="text-[14.5px] font-semibold text-[#C9C4B8]">Type your name</span>
          </button>
        )}
      </div>
      {(typing !== null || free.length === 0) && (
        <form className="rise-in mt-5 flex gap-2.5" onSubmit={(e) => { e.preventDefault(); asNew(); }}>
          <input autoFocus={typing !== null} value={typed} maxLength={PLAYER_NAME_MAX} onChange={(e) => { setTyping(e.target.value); setWrong(""); }} aria-label="Your name" placeholder="Your first name" autoComplete="given-name" className={`${BOX} min-w-0 flex-1`} />
          <button type="submit" disabled={busy} className={`${SMALL_GO} min-h-12 px-5`}>{busy ? "Joining…" : "Join"}</button>
        </form>
      )}
      {wrong && <p role="alert" className="mt-3 text-[15px] font-bold leading-snug text-red-300">{wrong}</p>}
      <div className={`${PANEL} mb-8 mt-7`}>
        <h2 className="text-[17px] font-bold">Not your usual name?</h2>
        <p className="text-[15px] leading-snug text-[#C9C4B8]">You can be Tom here and Big Tom in another group.</p>
      </div>
    </Stage>
  );
}

const Doors = ({ door }: { door: AtTheDoor }) => <WidePicture src={doorPicture(door.colour)} width={740} height={685} fade />;

/** An empty chair, and the card in front of it. */
function Seat({ door, name: whole }: { door: AtTheDoor; name: string }) {
  // The card in the picture is small: a long name is cut to its first word.
  const name = whole.length > 12 ? whole.split(" ")[0] : whole;
  return (
    <WidePicture src={seatPicture(door.colour)} width={780} height={534} fade>
      <span aria-hidden="true" className="absolute left-[43%] top-[58.2%] grid h-[10.6%] w-[13.4%] place-items-center overflow-hidden whitespace-nowrap font-bold leading-none  text-[#1b2a20]" style={{ fontSize: `clamp(6px, ${Math.min(15, 78 / Math.max(name.length, 4))}px, 15px)` }}>
        {name}
      </span>
    </WidePicture>
  );
}

function Waiting({ code, door, name, change }: { code: string; door: AtTheDoor; name: string; change: () => void }) {
  const [nudged, setNudged] = useState(false);
  const [alerts, setAlerts] = useState<"on" | "off" | "can't" | null>(null);
  useEffect(() => {
    let gone = false;
    getPushStatus(createSupabaseBrowserClient()).then((r) => !gone && setAlerts(r.status === "on" || r.status === "off" ? r.status : "can't"), () => {});
    return () => { gone = true; };
  }, []);
  const nudge = async () => {
    const said = await askApp("nudge", { code });
    if (!said.ok) return void toast.error(said.error);
    setNudged(true);
    toast.success(`${door.host} has been nudged`);
  };
  const turnOn = async () => {
    try {
      setAlerts((await subscribeToPush(createSupabaseBrowserClient())) === "on" ? "on" : "can't");
    } catch {
      toast.error("Alerts didn't turn on. Keep this page open instead.");
    }
  };
  return (
    <Stage at="waiting" colour={door.colour} wide={<Seat door={door} name={name} />}>
      <div className="text-center" role="status">
        <h1 className={`${TITLE} mt-3`}>{door.host} is just checking</h1>
        <p className={`${LEAD} mt-1.5`}>
          {name} has played here before, so {door.host} makes sure it&apos;s really you.{" "}
          {alerts === "on" ? "You'll get an alert." : "Keep this open, or tap the link again later."}
        </p>
      </div>
      <div className="mb-8 mt-6 grid gap-2.5">
        {alerts === "off" && (
          <button type="button" onClick={() => void turnOn()} className={PLAIN}><BellRing size={18} aria-hidden="true" />Tell me when I&apos;m in</button>
        )}
        <div className={`${PANEL} flex items-center gap-3`}>
          <p className="min-w-0 flex-1 leading-tight"><span className="block text-[17px] font-bold">In a hurry?</span><span className="text-[15px] text-[#C9C4B8]">{door.host} gets an alert as well</span></p>
          <button type="button" disabled={nudged} onClick={() => void nudge()} className={SMALL}>{nudged ? "Nudged" : "Send a nudge"}</button>
        </div>
        <div className={`${PANEL} flex items-center gap-3`}>
          <p className="min-w-0 flex-1 text-[17px] font-bold leading-tight">Picked the wrong name?</p>
          <button type="button" onClick={change} className={SMALL}>Change it</button>
        </div>
      </div>
    </Stage>
  );
}
