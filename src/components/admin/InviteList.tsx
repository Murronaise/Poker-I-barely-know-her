"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Plus } from "lucide-react";
import { SentPanel, useSendInvite } from "@/components/invite/SendInvite";
import PlayerAvatar from "@/components/PlayerAvatar";
import { PLAYER_NAME_MAX, validatePlayerName } from "@/lib/validation";

export type Invitee = {
  name: string;
  photo: string | null;
  nights: number;
  /** "4 nights waiting for them", or "Sent yesterday · 6 days left". */
  note: string;
  /** They've been sent a link they haven't used yet. */
  sent: boolean;
};
export type Member = { name: string; photo: string | null };

const LABEL = "mb-2.5 font-mono text-xs font-bold uppercase tracking-[0.14em] text-cyan-400";
const SEND = "min-h-11 shrink-0 rounded-xl px-4 text-sm font-black whitespace-nowrap transition-all active:scale-95 disabled:opacity-50";
const GREEN = "bg-[#39FF14] text-black hover:bg-[#5BFF3D] shadow-[0_0_16px_rgba(57,255,20,0.25)]";
const GHOST = "border border-white/15 bg-white/5 text-white hover:bg-white/10";

export default function InviteList({
  waiting,
  others,
  members,
  hosts,
}: {
  /** Played before, or been sent a link. */
  waiting: Invitee[];
  /** On the players list, but never played. */
  others: Invitee[];
  members: Member[];
  /** Other people who can run the game. */
  hosts: string[];
}) {
  const router = useRouter();
  const { busy, sent, send, clear } = useSendInvite();
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [showOthers, setShowOthers] = useState(false);

  const sendTo = async (name: string) => {
    const made = await send(name);
    // The list is drawn on the server: fetch it again so their row says "Sent today".
    if (made) router.refresh();
    return made;
  };
  const sendToNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    const wrong = validatePlayerName(name);
    setProblem(wrong);
    if (wrong || !(await sendTo(name))) return;
    setNewName("");
    setAdding(false);
  };
  const panelFor = (name: string) =>
    sent && sent.playerName.toLowerCase() === name.toLowerCase() ? <SentPanel sent={sent} onClose={clear} className="mt-2" /> : null;
  const listed = [...waiting, ...(showOthers ? others : []), ...members].some((p) => p.name.toLowerCase() === sent?.playerName.toLowerCase());

  const row = (p: Invitee, i: number) => (
    <li key={p.name} className="rise-in" style={{ "--rise-delay": `${i * 60}ms` } as React.CSSProperties}>
      <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-2.5 backdrop-blur-xl">
        <PlayerAvatar name={p.name} avatarUrl={p.photo} size={44} className="shrink-0 rounded-full border-2 border-[#39FF14]/40" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-black leading-tight">{p.name}</p>
          <p className={`mt-0.5 text-[13.5px] leading-snug ${p.sent ? "text-amber-400" : "text-white/65"}`}>{p.note}</p>
        </div>
        <button
          type="button"
          onClick={() => sendTo(p.name)}
          disabled={busy !== null}
          aria-label={`${p.sent ? "Send again" : "Send"} to ${p.name}`}
          className={`${SEND} ${p.sent ? GHOST : GREEN}`}
        >
          {busy === p.name ? "Making it…" : p.sent ? "Send again" : "Send"}
        </button>
      </div>
      {panelFor(p.name)}
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="invites-waiting">
        <h2 id="invites-waiting" className={LABEL}>Not on the app yet</h2>
        <ul className="flex flex-col gap-2">
          {waiting.map(row)}
          <li className="rounded-2xl border border-dashed border-[#39FF14]/40 bg-[#39FF14]/[0.04]">
            <button
              type="button"
              onClick={() => setAdding((open) => !open)}
              aria-expanded={adding}
              className="flex w-full items-center gap-3 p-2.5 text-left"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-dashed border-[#39FF14]/50 text-[#39FF14]">
                <Plus size={20} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-black leading-tight">Someone new</span>
                <span className="mt-0.5 block text-[13.5px] text-white/65">Type their name and send</span>
              </span>
              <ChevronRight size={20} aria-hidden="true" className={`mr-1.5 text-white/50 transition-transform ${adding ? "rotate-90" : ""}`} />
            </button>
            {adding && (
              <form onSubmit={sendToNew} className="rise-in px-2.5 pb-3" noValidate>
                <div className="flex gap-2">
                  <input
                    aria-label="Their name"
                    aria-describedby={problem ? "invite-name-problem" : undefined}
                    aria-invalid={!!problem}
                    autoFocus
                    value={newName}
                    onChange={(e) => { setNewName(e.target.value); setProblem(null); }}
                    maxLength={PLAYER_NAME_MAX}
                    placeholder="Their name"
                    autoComplete="off"
                    autoCapitalize="words"
                    enterKeyHint="send"
                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-black/40 px-3.5 text-base font-semibold placeholder-white/45 focus:border-[#39FF14]/60 focus:outline-none"
                  />
                  <button type="submit" disabled={busy !== null || !newName.trim()} className={`${SEND} ${GREEN}`}>
                    {busy !== null && busy === newName.trim() ? "Making it…" : "Send"}
                  </button>
                </div>
                {problem && <p id="invite-name-problem" role="alert" className="mt-2 text-sm text-red-300">{problem}</p>}
              </form>
            )}
          </li>
        </ul>
        {sent && !listed && panelFor(sent.playerName)}
        {others.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setShowOthers((open) => !open)}
              aria-expanded={showOthers}
              className="mt-1 flex min-h-11 items-center gap-1.5 text-sm font-bold text-white/65 hover:text-white"
            >
              {others.length} more on your players list who {others.length === 1 ? "hasn't" : "haven't"} played
              <ChevronRight size={16} aria-hidden="true" className={`transition-transform ${showOthers ? "rotate-90" : ""}`} />
            </button>
            {showOthers && <ul className="mt-1 flex flex-col gap-2">{others.map(row)}</ul>}
          </>
        )}
      </section>

      {members.length > 0 && (
        <section aria-labelledby="invites-members">
          <h2 id="invites-members" className={LABEL}>Already on the app</h2>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-xl">
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] gap-x-1 gap-y-2">
              {members.map((p) => (
                <li key={p.name}>
                  <button
                    type="button"
                    onClick={() => setAsking(asking === p.name ? null : p.name)}
                    aria-expanded={asking === p.name}
                    className={`flex w-full flex-col items-center gap-1 rounded-xl px-0.5 py-1.5 transition-colors ${asking === p.name ? "bg-white/10" : "hover:bg-white/5"}`}
                  >
                    <PlayerAvatar name={p.name} avatarUrl={p.photo} size={42} className="rounded-full border-2 border-[#39FF14]/40" />
                    <span className="w-full truncate text-center text-xs font-bold text-white/75">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            {asking ? (
              <div className="rise-in mt-2 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
                <p className="min-w-0 text-sm text-white/75">
                  Send <b className="text-white">{asking}</b> a new link? Their other phones stay logged in.
                </p>
                <button type="button" onClick={() => sendTo(asking)} disabled={busy !== null} className={`${SEND} ${GREEN}`}>
                  {busy === asking ? "Making it…" : "Send"}
                </button>
              </div>
            ) : (
              <p className="mt-2 text-[13.5px] leading-snug text-white/65">Changed phone, or can&apos;t get in? Tap them to send a new link.</p>
            )}
          </div>
          {asking && panelFor(asking)}
          {hosts.length > 0 && (
            <p className="mt-3 text-[13.5px] leading-snug text-white/55">
              {hosts.join(" and ")} {hosts.length === 1 ? "isn't" : "aren't"} here because anyone who can run the game logs in with a password.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
