"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { ChevronRight, Plus } from "@/components/icons";
import { FIELD, SMALL, SMALL_GO } from "@/components/vault/kit";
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

const LABEL = "mb-2 text-[19px] font-bold leading-tight text-white";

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
      <div className="flex min-h-[66px] items-center gap-3 border-b border-white/[0.08] py-2">
        <PlayerAvatar name={p.name} avatarUrl={p.photo} size={44} className="shrink-0 rounded-full border border-white/20" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[17px] font-bold leading-tight">{p.name}</p>
          <p className={`mt-0.5 text-[15px] leading-snug ${p.sent ? "text-[#FF9F2E]" : "text-[#C9C4B8]"}`}>{p.note}</p>
        </div>
        <button
          type="button"
          onClick={() => sendTo(p.name)}
          disabled={busy !== null}
          aria-label={`${p.sent ? "Send again" : "Send"} to ${p.name}`}
          className={p.sent ? SMALL : SMALL_GO}
        >
          {busy === p.name ? "Making it…" : p.sent ? "Send again" : "Send"}
        </button>
      </div>
      {panelFor(p.name)}
    </li>
  );

  return (
    <div className="flex flex-col gap-8 pt-2">
      <section aria-labelledby="invites-waiting">
        <h2 id="invites-waiting" className={LABEL}>Not on the app yet</h2>
        <ul>
          {waiting.map(row)}
          <li className="border-b border-white/[0.08]">
            <button
              type="button"
              onClick={() => setAdding((open) => !open)}
              aria-expanded={adding}
              className="flex min-h-[66px] w-full items-center gap-3 py-2 text-left"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-dashed border-[#93692F] text-[#E8C98F]">
                <Plus size={20} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-bold leading-tight">Someone new</span>
                <span className="mt-0.5 block text-[15px] text-[#C9C4B8]">Type their name and send</span>
              </span>
              <ChevronRight size={20} aria-hidden="true" className={`mr-1.5 text-white/50 transition-transform ${adding ? "rotate-90" : ""}`} />
            </button>
            {adding && (
              <form onSubmit={sendToNew} className="rise-in pb-4" noValidate>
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
                    className={`${FIELD} min-w-0 flex-1`}
                  />
                  <button type="submit" disabled={busy !== null || !newName.trim()} className={SMALL_GO}>
                    {busy !== null && busy === newName.trim() ? "Making it…" : "Send"}
                  </button>
                </div>
                {problem && <p id="invite-name-problem" role="alert" className="mt-2 text-[15px] font-semibold text-red-400">{problem}</p>}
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
              className="mt-1 flex min-h-11 items-center gap-1.5 text-left text-[15px] font-semibold text-[#C9C4B8] hover:text-white"
            >
              {others.length} more on your players list who {others.length === 1 ? "hasn't" : "haven't"} played
              <ChevronRight size={16} aria-hidden="true" className={`transition-transform ${showOthers ? "rotate-90" : ""}`} />
            </button>
            {showOthers && <ul>{others.map(row)}</ul>}
          </>
        )}
      </section>

      {members.length > 0 && (
        <section aria-labelledby="invites-members">
          <h2 id="invites-members" className={LABEL}>Already on the app</h2>
          <div className="pt-2">
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(62px,1fr))] gap-x-1 gap-y-2">
              {members.map((p) => (
                <li key={p.name}>
                  <button
                    type="button"
                    onClick={() => setAsking(asking === p.name ? null : p.name)}
                    aria-expanded={asking === p.name}
                    className={`flex w-full flex-col items-center gap-1 rounded-xl px-0.5 py-1.5 transition-colors ${asking === p.name ? "bg-white/10" : "hover:bg-white/5"}`}
                  >
                    <PlayerAvatar name={p.name} avatarUrl={p.photo} size={42} className="rounded-full border border-white/20" />
                    <span className="w-full truncate text-center text-[14px] font-semibold text-white">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            {asking ? (
              <div className="rise-in mt-2 flex items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
                <p className="min-w-0 text-[15px] leading-snug text-[#C9C4B8]">
                  Send <b className="text-white">{asking}</b> a new link? Their other phones stay logged in.
                </p>
                <button type="button" onClick={() => sendTo(asking)} disabled={busy !== null} className={SMALL_GO}>
                  {busy === asking ? "Making it…" : "Send"}
                </button>
              </div>
            ) : (
              <p className="mt-2 text-[15px] leading-snug text-[#C9C4B8]">Changed phone, or can&apos;t get in? Tap them to send a new link.</p>
            )}
          </div>
          {asking && panelFor(asking)}
          {hosts.length > 0 && (
            <p className="mt-3 text-[15px] leading-snug text-[#C9C4B8]">
              {hosts.join(" and ")} {hosts.length === 1 ? "isn't" : "aren't"} here because anyone who can run the game logs in with a password.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
