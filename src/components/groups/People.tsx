"use client";

// Everyone in the group, who's asking to be let in, and the link that lets them.

import { useState } from "react";
import { ChevronRight, Copy, KeyRound, MessageCircle, UserPlus } from "@/components/icons";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import PlayerAvatar from "@/components/PlayerAvatar";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { showCode } from "@/lib/groups/joining";
import type { Asking } from "@/lib/groups/joining-db";
import type { Look } from "@/lib/groups/look";
import Link, { useRouter } from "@/lib/groups/nav";
import { profileSlug } from "@/lib/registered-players";
import { askGroup } from "./ask";
import GroupCard, { GO, PANEL, PLAIN, QUIET, RED, SMALL, WARN } from "./GroupCard";
import QrSquare from "./QrSquare";
import Sheet from "./Sheet";
import { Face, inviteWords } from "./StartGroup";

export type Person = { id: string; userId: string | null; name: string; role: "host" | "cohost" | "player"; joined: string | null; avatarUrl?: string };
type Props = {
  group: Look & { name: string };
  /** The site's own address, for the link. */
  site: string;
  join: string;
  people: Person[];
  asking: (Asking & { when: string })[];
  me: string;
  iHost: boolean;
  /** Who's been asked to take over. */
  offered: string | null;
  /** Toby's group sends each player a link of their own instead. */
  ownInvites: boolean;
};

export default function People({ group, site, join, people, asking, me, iHost, offered, ownInvites }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [gone, setGone] = useState<string[]>([]);
  const [open, setOpen] = useState<Person | "link" | null>(null);
  const [taking, setTaking] = useState(false);
  const [code, setCode] = useState(join);
  const link = `${site}/join/${code}`;

  const run = async (key: string, what: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
    if (busy) return false;
    setBusy(key);
    const said = await what();
    setBusy("");
    if (!said.ok) toast.error(said.error ?? "That didn't work.");
    else toast.success(done);
    router.refresh();
    return said.ok;
  };
  const answer = async (a: Asking, yes: boolean) => {
    if (!yes && !(await askToConfirm({ title: `Not ${a.name}?`, body: `They won't get in as ${a.name}, but they can still pick another name.`, confirmLabel: `No, that isn't ${a.name}`, cancelLabel: "Go back" }))) return;
    if (await run(a.id, () => askGroup("answer", { request: a.id, yes }), yes ? `${a.name} is in` : "They've been turned away")) setGone((g) => [...g, a.id]);
  };
  const shut = () => {
    setOpen(null);
    setTaking(false);
  };
  const takeOut = async (p: Person) => {
    if (await run("out", () => askGroup("remove", { member: p.id }), p.userId ? `${p.name} is out of the group` : `${p.name} is off the list`)) shut();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy the link. Use WhatsApp instead.");
    }
  };
  const newLink = async () => {
    if (!(await askToConfirm({ title: "Make a new link?", body: "The old link and code stop working straight away. Everybody who's in stays in.", confirmLabel: "Yes, make a new one", cancelLabel: "Keep this one" }))) return;
    setBusy("link");
    const said = await askGroup<{ join: string }>("link", {});
    setBusy("");
    if (!said.ok) return void toast.error(said.error);
    setCode(said.join);
    toast.success("That's your new link");
  };

  return (
    <>
      {asking.filter((a) => !gone.includes(a.id)).map((a) => (
        <section key={a.id} aria-label={`Is this ${a.name}?`} className={`${WARN} mt-3.5`}>
          <div className="flex items-center gap-3">
            <Face name={a.name} className="!border-[#E8C98F]" />
            <p className="min-w-0 flex-1 leading-tight">
              <span className="block text-base font-extrabold">Is this {a.name}?</span>
              <span className="text-[15px] text-white/70 [overflow-wrap:anywhere]">{a.email}, {a.when}</span>
            </p>
          </div>
          <p className="my-3 text-[15px] leading-snug text-white/75">They&apos;ll get {a.name}&apos;s {a.nights} {a.nights === 1 ? "night" : "nights"}, and what&apos;s owed.</p>
          <div className="grid grid-cols-[1fr_1.6fr] gap-2.5">
            <button type="button" disabled={!!busy} onClick={() => void answer(a, false)} className={SMALL}>No</button>
            <button type="button" disabled={!!busy} onClick={() => void answer(a, true)} className={`${SMALL} !border-transparent !bg-[#7DFF62] !text-[#04140a]`}>{busy === a.id ? "One moment…" : `Yes, that's ${a.name}`}</button>
          </div>
        </section>
      ))}

      {offered && (
        <section className={`${WARN} mt-3.5 flex flex-wrap items-center gap-3`}>
          <p className="min-w-0 flex-1 leading-tight"><span className="block text-base font-extrabold">Waiting for {offered}</span><span className="text-[15px] text-white/70">You&apos;re the host until they say yes</span></p>
          {iHost && <button type="button" disabled={!!busy} onClick={() => void run("offer", () => askGroup("host", { member: null }), "You're still the host")} className={SMALL}>Take it back</button>}
        </section>
      )}

      <ul className={`${PANEL} mt-3.5 divide-y divide-white/[0.08] !py-1`}>
        {people.map((p) => {
          const mine = p.userId !== null && p.userId === me;
          const what = p.role === "host" ? "Host" : p.role === "cohost" ? "Co-host" : p.joined ? `Joined ${p.joined}` : "Hasn't joined yet";
          const row = (
            <>
              <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size={44} className="shrink-0 rounded-full border-2 border-white/20" />
              <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-base font-extrabold">{p.name}</span><span className="text-[15px] text-white/65">{what}{mine ? " · you" : ""}</span></span>
            </>
          );
          return (
            <li key={p.id}>
              {!p.userId || !p.joined ? (
                <div className="flex min-h-[62px] items-center gap-3">
                  {ownInvites ? row : <button type="button" onClick={() => setOpen(p)} className="flex min-h-[62px] min-w-0 flex-1 items-center gap-3 text-left">{row}</button>}
                  {ownInvites
                    ? <Link href="/admin/invites" className={SMALL}>Invite</Link>
                    : <a href={whatsappShareUrl(inviteWords(group.name, link))} target="_blank" rel="noopener noreferrer" aria-label={`Remind ${p.name} on WhatsApp`} className={SMALL}>Remind</a>}
                </div>
              ) : p.role === "host" || mine ? <div className="flex min-h-[62px] items-center gap-3">{row}</div> : (
                <button type="button" onClick={() => setOpen(p)} className="group flex min-h-[62px] w-full items-center gap-3 text-left">
                  {row}<ChevronRight size={18} aria-hidden="true" className="shrink-0 text-white/55 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
            </li>
          );
        })}
        <li>
          <Link href="/players/new" className="flex min-h-[58px] items-center gap-3 text-base font-extrabold transition-colors hover:text-[#7DFF62]">
            <span className="grid size-11 place-items-center rounded-full border-2 border-dashed border-white/30"><UserPlus size={18} aria-hidden="true" /></span>Add a name
          </Link>
        </li>
      </ul>

      <Row title="The group's link" why="Send it, or make a new one to stop the old" tap={() => setOpen("link")} />
      {iHost && !offered && people.some((p) => p.role !== "host" && p.userId && p.joined) && (
        <Link href="/admin/people/host" className={`${PANEL} group mt-3.5 flex items-center gap-3 transition-colors hover:border-white/30`}>
          <KeyRound size={20} aria-hidden="true" className="shrink-0 text-cyan-300" />
          <span className="min-w-0 flex-1 leading-tight"><span className="block text-base font-extrabold">Hand over to a new host</span><span className="text-[15px] text-white/65">If you&apos;re leaving, or just want a rest</span></span>
          <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-white/55" />
        </Link>
      )}

      {open === "link" && (
        <Sheet title="The group's link" close={() => setOpen(null)}>
          <GroupCard look={group} name={group.name} className="mt-4" art={<QrSquare text={link} className="w-[7.5rem] p-2.5" />}>
            <p className="mt-2 text-sm">Scan it, or type</p>
            <p className="text-[1.35rem] font-extrabold leading-tight tracking-[0.05em] text-white">{showCode(code)}</p>
          </GroupCard>
          <div className="mt-4 grid gap-2.5">
            <a href={whatsappShareUrl(inviteWords(group.name, link))} target="_blank" rel="noopener noreferrer" className={GO}><MessageCircle size={20} aria-hidden="true" />Send it on WhatsApp</a>
            <button type="button" onClick={() => void copy()} className={PLAIN}><Copy size={18} aria-hidden="true" />Copy the link</button>
            <button type="button" disabled={!!busy} onClick={() => void newLink()} className={QUIET}>Make a new link</button>
          </div>
        </Sheet>
      )}
      {open && open !== "link" && !taking && (
        <Sheet title={open.name} close={shut}>
          <div className="mt-4 grid gap-2.5">
            <Link href={`/profile/${profileSlug(open.name)}`} className={PLAIN}>See their page</Link>
            {open.userId && <Link href="/admin/roles" className={PLAIN}>{open.role === "cohost" ? "Stop them being a co-host" : "Make them a co-host"}</Link>}
            {!open.userId && <Link href="/admin/invites" className={PLAIN}>Send them their own link</Link>}
            {(iHost || open.role === "player") && <button type="button" onClick={() => setTaking(true)} className={QUIET}>{open.userId ? "Take them out of the group" : "Take them off the list"}</button>}
          </div>
        </Sheet>
      )}
      {open && open !== "link" && taking && (
        <Sheet title={open.userId ? `Take ${open.name} out?` : `Take ${open.name} off the list?`} close={shut}>
          <div className={`${PANEL} mt-4 divide-y divide-white/[0.08] !py-1`}>
            {(open.userId ? [
              ["Their nights stay", "And so does anything that's owed, either way"],
              [ownInvites ? "They won't be in the group any more" : "They won't see the group any more", "They aren't sent an alert about it"],
              ["They can't walk back in", "If they ask to come back, you decide. If you're worried they'll try with a new login, make a new link too"],
            ] : [
              ["Any nights stay", "And so does anything that's owed"],
              ["Changed your mind?", "Add the name again and it's all still there"],
            ]).map(([what, why]) => <p key={what} className="py-3 leading-tight"><span className="block text-base font-extrabold">{what}</span><span className="text-[15px] text-white/65">{why}</span></p>)}
          </div>
          <div className="mt-4 grid gap-2.5">
            <button type="button" onClick={shut} className={PLAIN}>Keep {open.name}</button>
            <button type="button" disabled={!!busy} onClick={() => void takeOut(open)} className={RED}>{busy === "out" ? "One moment…" : `Take ${open.name} ${open.userId ? "out" : "off"}`}</button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function Row({ title, why, tap }: { title: string; why: string; tap: () => void }) {
  return (
    <button type="button" onClick={tap} className={`${PANEL} group mt-3.5 flex w-full items-center gap-3 text-left transition-colors hover:border-white/30`}>
      <span className="min-w-0 flex-1 leading-tight"><span className="block text-base font-extrabold">{title}</span><span className="text-[15px] text-white/65">{why}</span></span>
      <ChevronRight size={18} aria-hidden="true" className="shrink-0 text-white/55 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
