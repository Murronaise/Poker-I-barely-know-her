"use client";

// Starting a group: three short questions, then the link to bring everybody in.
// The card at the top is the group's own, and fills in as you go.

import { useEffect, useId, useState, type ReactNode } from "react";
import { Copy, MessageCircle, X } from "@/components/icons";
import { toast } from "sonner";
import { useRouter } from "@/lib/groups/nav";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { showCode, tidyCode, MOST_PLAYERS } from "@/lib/groups/joining";
import { inGroup } from "@/lib/groups/address";
import { laidPicture, type Look } from "@/lib/groups/look";
import { CURRENCIES, GROUP_NAME_MAX, VENUE_MAX, type CurrencyCode } from "@/lib/groups/settings";
import { DAYS, twoLetters, whenTheyPlay } from "@/lib/groups/words";
import { validatePlayerName, PLAYER_NAME_MAX } from "@/lib/validation";
import { askApp } from "./ask";
import GroupCard, { BOX, GO, LEAD, PANEL, PLAIN, QUIET, SMALL, TITLE } from "./GroupCard";
import { ColourPicker, EmblemPicker } from "./LookPicker";
import MakeLogin from "./MakeLogin";
import { forgetMyGroups } from "./use-my-groups";
import QrSquare from "./QrSquare";
import Stage, { WidePicture } from "./Stage";

type Draft = Look & { code: string; name: string; venue: string; days: number[]; currency: CurrencyCode; buyIn: string; host: string; players: string[] };
type Step = "code" | 1 | 2 | 3 | "login";
type Made = { code: string; join: string };

const NEW: Draft = { colour: "green", emblem: "spade", code: "", name: "", venue: "", days: [5], currency: "GBP", buyIn: "20", host: "", players: [] };
const KEPT = "start-a-group";
const COSTS = ["10", "20", "50"];

function Question({ title, children }: { title: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <section className={`${PANEL} mt-3`}>
      <h2 id={id} className="text-base font-extrabold">{title}</h2>
      {children(id)}
    </section>
  );
}

const chip = (on: boolean) => `min-h-11 rounded-[14px] border px-3.5 font-bold transition-colors ${on ? "border-[#7DFF62]/70 bg-[#7DFF62]/15 text-[#7DFF62]" : "border-white/15 bg-black/30 text-white/80 hover:border-white/40"}`;

export default function StartGroup({ signedIn, owner, myName, startCode }: { signedIn: boolean; owner: boolean; myName: string; startCode: string }) {
  const router = useRouter();
  const first: Step = owner ? 1 : "code";
  const [step, setStep] = useState<Step>(first);
  const [d, setD] = useState<Draft>({ ...NEW, host: myName, code: startCode && showCode(startCode) });
  const [other, setOther] = useState(false);
  const [typing, setTyping] = useState("");
  const [wrong, setWrong] = useState("");
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Made | null>(null);

  // Making a login can mean going off to your email, so it's all here when you get back.
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as { d: Draft; step: Step } | null;
        if (!kept) return;
        setD({ ...NEW, ...kept.d, host: kept.d.host || myName, code: startCode ? showCode(startCode) : kept.d.code });
        setOther(!COSTS.includes(kept.d.buyIn));
        setStep(kept.step === "login" ? 3 : kept.step);
      } catch { /* start afresh */ }
    }, 0);
    return () => clearTimeout(id);
  }, [myName, startCode]);
  const keep = (next: Draft, at: Step) => {
    try { sessionStorage.setItem(KEPT, JSON.stringify({ d: next, step: at })); } catch { /* private window */ }
  };
  const set = (change: Partial<Draft>) => {
    setWrong("");
    setD((was) => {
      const next = { ...was, ...change };
      keep(next, step);
      return next;
    });
  };
  const goTo = (at: Step) => {
    setWrong("");
    keep(d, at);
    setStep(at);
  };

  const symbol = CURRENCIES[d.currency].symbol;
  const cost = Number(d.buyIn.replace(",", "."));
  const empty = (words: string) => <span className="text-white/50">{words}</span>;

  const fromCode = async () => {
    const code = tidyCode(d.code);
    if (!code) return setWrong("Codes are 8 letters and numbers. Check it and try again.");
    setBusy(true);
    const said = await askApp<{ works: boolean }>(`starters?code=${code}`);
    setBusy(false);
    if (!said.ok) return setWrong(said.error);
    if (!said.works) return setWrong("That code doesn't work, or it's been used. Ask for another.");
    goTo(1);
  };
  const toTwo = () => (d.name.trim() ? goTo(2) : setWrong("Give the group a name."));
  const toThree = () => {
    if (!d.venue.trim()) return setWrong("Type where you play.");
    if (!(cost > 0 && cost <= 1000)) return setWrong("Type what it costs to sit down, up to 1,000.");
    goTo(3);
  };
  const add = (): string[] | null => {
    const name = typing.trim();
    if (!name) return d.players;
    if (validatePlayerName(name)) return (setWrong("Use 2 to 24 letters or numbers for a name."), null);
    if ([d.host.trim(), ...d.players].some((p) => p.toLowerCase() === name.toLowerCase())) return (setWrong(`${name} is on the list already.`), null);
    if (d.players.length >= MOST_PLAYERS) return (setWrong("That's plenty to start with. Add the rest after."), null);
    const players = [...d.players, name];
    set({ players });
    setTyping("");
    return players;
  };

  const start = async (players: string[]): Promise<string | null> => {
    const said = await askApp<Made>("start", { ...d, buyIn: cost, venue: d.venue.trim(), host: d.host.trim(), players });
    if (!said.ok) return said.error;
    try { sessionStorage.removeItem(KEPT); } catch { /* fine */ }
    forgetMyGroups();
    setMade({ code: said.code, join: said.join });
    return null;
  };
  const open = async (skip: boolean) => {
    if (busy) return;
    if (validatePlayerName(d.host.trim())) return setWrong("Type your own name: 2 to 24 letters or numbers.");
    const players = skip ? d.players : add();
    if (!players) return;
    if (!signedIn) return goTo("login");
    setBusy(true);
    const problem = await start(players);
    setBusy(false);
    if (problem) setWrong(problem);
  };

  if (made) return <TheTablesSet d={d} made={made} />;

  const problem = wrong && <p role="alert" className="text-[15px] font-bold leading-snug text-red-300">{wrong}</p>;

  if (step === "code") {
    return (
      <Stage at="code" back={() => router.back()} foot={<>{problem}<button type="button" disabled={busy} onClick={() => void fromCode()} className={GO}>{busy ? "Checking…" : "Next"}</button></>}>
        <h1 className={`${TITLE} mt-4`}>Start a group</h1>
        <p className={`${LEAD} mt-1.5`}>We&apos;re still trying this out, so you need a code from Toby to start one. Joining one doesn&apos;t need it.</p>
        <Question title="Your starting code">
          {(id) => <input aria-labelledby={id} value={d.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} onKeyDown={(e) => e.key === "Enter" && void fromCode()} maxLength={20} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="K7QM 4XRT" className={`${BOX} mt-2.5 tracking-[0.12em]`} />}
        </Question>
      </Stage>
    );
  }

  if (step === "login") {
    return (
      <Stage at="login" colour={d.colour} glow back={() => goTo(3)}>
        <MakeLogin
          name={d.host.trim()} backTo="/start" go="Open the doors" done={() => start(d.players)}
          above={<>
            <GroupCard look={d} name={d.name.trim()} className="mt-4"><p>You&apos;re the host</p></GroupCard>
            <h1 className={`${TITLE} mt-6 text-center`}>Nearly there, {d.host.trim()}</h1>
            <p className={`${LEAD} mt-1 text-center`}>So you can get back in on any phone.</p>
          </>}
        />
      </Stage>
    );
  }

  if (step === 1) {
    return (
      <Stage at="1" step={1} back={() => (owner ? router.back() : goTo("code"))} foot={<>{problem}<button type="button" onClick={toTwo} className={GO}>Next</button></>}>
        <h1 className={`${TITLE} mt-4`}>Start a group</h1>
        <p className={`${LEAD} mt-1`}>For everyone you play with.</p>
        <GroupCard look={d} name={d.name.trim() || empty("Your group")} className="mt-3.5">
          <p>{empty("Your nights go here")}</p>
          <p>{empty("Your place goes here")}</p>
        </GroupCard>
        <Question title="What's it called?">
          {(id) => <input aria-labelledby={id} value={d.name} maxLength={GROUP_NAME_MAX} onChange={(e) => set({ name: e.target.value })} onKeyDown={(e) => e.key === "Enter" && toTwo()} autoComplete="off" placeholder="Hilltop Poker" className={`${BOX} mt-2.5`} />}
        </Question>
        <Question title="Pick its colour">{(id) => <ColourPicker labelledBy={id} picked={d.colour} pick={(colour) => set({ colour })} />}</Question>
        <Question title="And its emblem">{(id) => <EmblemPicker labelledBy={id} picked={d.emblem} pick={(emblem) => set({ emblem })} />}</Question>
      </Stage>
    );
  }

  if (step === 2) {
    return (
      <Stage at="2" step={2} back={() => goTo(1)} foot={<>{problem}<button type="button" onClick={toThree} className={GO}>Next</button></>}>
        <h1 className="sr-only">How you play</h1>
        <GroupCard look={d} name={d.name.trim()} className="mt-3">
          <p>{whenTheyPlay(d.days, "every")}</p>
          <p className="[overflow-wrap:anywhere]">{d.venue.trim() || empty("Your place goes here")}</p>
        </GroupCard>
        <Question title="Where do you play?">
          {(id) => <input aria-labelledby={id} value={d.venue} maxLength={VENUE_MAX} onChange={(e) => set({ venue: e.target.value })} autoComplete="off" placeholder="Marcus's flat" className={`${BOX} mt-2.5`} />}
        </Question>
        <Question title="Which days?">
          {(id) => (
            <div role="group" aria-labelledby={id} className="mt-2.5 grid grid-cols-7 gap-[5px]">
              {DAYS.map(([n, short, long]) => {
                const on = d.days.includes(n);
                const next = on ? d.days.filter((x) => x !== n) : [...d.days, n].sort();
                return <button key={n} type="button" aria-label={long} aria-pressed={on} onClick={() => next.length > 0 && set({ days: next })} className={`${chip(on)} !px-0 text-sm`}>{short}</button>;
              })}
            </div>
          )}
        </Question>
        <Question title="What does it cost to sit down?">
          {(id) => (
            <div role="group" aria-labelledby={id} className="mt-2.5 flex flex-wrap gap-[7px]">
              <label className={`${chip(true)} relative flex items-center gap-1`}>
                <span className="sr-only">Currency</span>
                <span aria-hidden="true">{symbol} ▾</span>
                <select value={d.currency} onChange={(e) => set({ currency: e.target.value as CurrencyCode })} className="absolute inset-0 cursor-pointer bg-[#15171A] text-base opacity-0">
                  {(Object.keys(CURRENCIES) as CurrencyCode[]).map((c) => <option key={c} value={c}>{CURRENCIES[c].symbol} {CURRENCIES[c].name}</option>)}
                </select>
              </label>
              {COSTS.map((c) => <button key={c} type="button" aria-pressed={!other && d.buyIn === c} onClick={() => { setOther(false); set({ buyIn: c }); }} className={chip(!other && d.buyIn === c)}>{c}</button>)}
              {other
                ? <input autoFocus aria-label="Another amount" inputMode="decimal" maxLength={7} value={d.buyIn} onChange={(e) => set({ buyIn: e.target.value })} className={`${BOX} !min-h-11 !w-24`} />
                : <button type="button" onClick={() => { setOther(true); set({ buyIn: "" }); }} className={chip(false)}>Other</button>}
            </div>
          )}
        </Question>
      </Stage>
    );
  }

  return (
    <Stage
      at="3" step={3} back={() => goTo(2)}
      foot={<>
        {problem}
        <button type="button" disabled={busy} onClick={() => void open(false)} className={GO}>{busy ? "Setting up…" : "Open the doors"}</button>
        {d.players.length === 0 && <button type="button" disabled={busy} onClick={() => void open(true)} className={QUIET}>Skip, I&apos;ll add them later</button>}
      </>}
    >
      <h1 className={`${TITLE} mt-4`}>Who plays?</h1>
      <p className={`${LEAD} mt-1`}>Just first names. You can score a night with them before they&apos;ve joined.</p>
      <div className={`${PANEL} mt-3.5 divide-y divide-white/[0.08] !py-1`}>
        <label className="flex min-h-[70px] items-center gap-3 py-2">
          <Face name={d.host || "?"} />
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-white/65">You. You&apos;re the host.</span>
            <input value={d.host} maxLength={PLAYER_NAME_MAX} onChange={(e) => set({ host: e.target.value })} aria-label="Your name" placeholder="Your first name" autoComplete="given-name" className={`${BOX} mt-1 !min-h-11`} />
          </span>
        </label>
        {d.players.map((p) => (
          <div key={p} className="flex min-h-[58px] items-center gap-3">
            <Face name={p} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-base font-extrabold">{p}</span>
              <span className="text-sm text-white/65">Hasn&apos;t joined yet</span>
            </span>
            <button type="button" onClick={() => set({ players: d.players.filter((x) => x !== p) })} aria-label={`Take ${p} off`} className="-mr-3 grid size-11 place-items-center text-white/60 hover:text-white"><X size={18} aria-hidden="true" /></button>
          </div>
        ))}
      </div>
      <form className="mt-3 flex gap-2.5" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input value={typing} maxLength={PLAYER_NAME_MAX} onChange={(e) => { setTyping(e.target.value); setWrong(""); }} aria-label="Another name" placeholder="Another name" autoComplete="off" className={`${BOX} min-w-0 flex-1`} />
        <button type="submit" className={`${SMALL} min-h-[50px] px-5`}>Add</button>
      </form>
    </Stage>
  );
}

export function Face({ name, className = "" }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full border-2 border-white/20 bg-[#1a212c] text-[14.5px] font-black ${className}`}>{twoLetters(name)}</span>;
}

function TheTablesSet({ d, made }: { d: Draft; made: Made }) {
  const link = `${window.location.origin}/join/${made.join}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy the link. Use WhatsApp instead.");
    }
  };
  return (
    <Stage
      at="made"
      wide={<WidePicture src={laidPicture(d.colour)} width={780} height={534} fade />}
      foot={<>
        <a href={whatsappShareUrl(inviteWords(d.name.trim(), link))} target="_blank" rel="noopener noreferrer" className={GO}><MessageCircle size={20} aria-hidden="true" />Send it on WhatsApp</a>
        <button type="button" onClick={() => void copy()} className={PLAIN}><Copy size={18} aria-hidden="true" />Copy the link</button>
        {/* A whole new page, so nothing's left over from another group. */}
        <a href={inGroup(made.code, "/")} className={QUIET}>Go to the group</a>
      </>}
    >
      <div className="-mt-8 text-center">
        <h1 className={TITLE}>The table&apos;s set</h1>
        <p className={`${LEAD} mt-1`}>Now get everyone in.</p>
      </div>
      <GroupCard look={d} name={d.name.trim()} className="mt-4" art={<QrSquare text={link} className="w-[7.5rem] p-2.5" />}>
        <p className="mt-2 text-sm">Scan it, or type</p>
        <p className="text-[1.35rem] font-extrabold leading-tight tracking-[0.05em] text-white">{showCode(made.join)}</p>
      </GroupCard>
    </Stage>
  );
}

export const inviteWords = (group: string, link: string) => `Come and play at ${group}. Tap this, find your name and you're in: ${link}`;
