"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUp, CalendarClock, ChevronDown, Eye, Hammer, History, Lock, Sparkles, Wrench, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import BackLink from "@/components/BackLink";
import PageTitle from "@/components/PageTitle";
import {
  TYPE_ORDER,
  dayCounts,
  dayHeadline,
  filterChangelogForViewer,
  groupChangelogByMonth,
  groupItemsByType,
  sayDay,
  typeLabel,
  type ChangelogDay,
  type ChangelogEntry,
  type ChangelogItem,
  type ChangelogItemType,
  type ChangelogMonth,
} from "@/lib/changelog-view";
import { parseComingUp, type ComingUpItem } from "@/lib/feedback";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useIsAdmin } from "@/lib/use-is-admin";

const LOOKS: Record<ChangelogItemType, { icon: LucideIcon; text: string; disc: string; row: string }> = {
  feature: { icon: Sparkles, text: "text-[#39FF14]", disc: "bg-[#39FF14]/15 text-[#39FF14]", row: "border-[#39FF14]/25 bg-[linear-gradient(135deg,rgba(57,255,20,0.09),rgba(255,255,255,0.03)_55%)]" },
  improvement: { icon: ArrowUp, text: "text-cyan-300", disc: "bg-cyan-400/15 text-cyan-300", row: "border-white/10 bg-white/[0.04]" },
  fix: { icon: Wrench, text: "text-amber-300", disc: "bg-amber-400/15 text-amber-300", row: "border-white/10 bg-white/[0.04]" },
  breaking: { icon: History, text: "text-orange-300", disc: "bg-orange-400/15 text-orange-300", row: "border-orange-400/25 bg-orange-400/[0.06]" },
};

export default function WhatsNew({ recent, hasMore }: { recent: ChangelogEntry[]; hasMore: boolean }) {
  const isAdmin = useIsAdmin();
  const [asPlayer, setAsPlayer] = useState(false);
  const [everything, setEverything] = useState<ChangelogEntry[] | null>(null);
  const [fetching, setFetching] = useState(false);
  const hostView = isAdmin && !asPlayer;

  const days = useMemo(
    () => groupChangelogByMonth(filterChangelogForViewer(recent, hostView)).flatMap((m) => m.days),
    [recent, hostView],
  );
  const older = useMemo(
    () => (everything ? groupChangelogByMonth(filterChangelogForViewer(everything.slice(recent.length), hostView)) : []),
    [everything, recent.length, hostView],
  );
  const comingUp = useComingUp();
  const [latest, ...others] = days;

  const showOlder = async () => {
    setFetching(true);
    try {
      setEverything((await import("@/lib/changelog")).changelog);
    } catch {
      toast.error("Couldn't get the older news. Check your signal, then try again.");
    }
    setFetching(false);
  };

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="mx-auto max-w-3xl">
        <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-6" />
        <PageTitle picture="top-news" eyebrow="Hear all about it" title="What’s New" subtitle="What’s been added, made better and fixed." />

        <div className="mt-6 flex flex-col gap-5">
          {isAdmin && <ViewSwitch asPlayer={asPlayer} onChange={setAsPlayer} />}
          {latest && <Latest key={latest.date} day={latest} version={recent[0].version} hostView={hostView} />}
          {comingUp.length > 0 && <ComingUp items={comingUp} />}

          {others.length > 0 && (
            <section aria-labelledby="lately">
              <h2 id="lately" className="mb-3 text-sm font-black uppercase tracking-[0.16em] text-white/70">Lately</h2>
              <Days days={others} hostView={hostView} />
            </section>
          )}

          {everything ? (
            older.map((month, i) => <Month key={month.key} month={month} startOpen={i === 0} hostView={hostView} />)
          ) : (
            hasMore && (
              <button
                type="button"
                onClick={showOlder}
                disabled={fetching}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-bold text-white/85 transition-all hover:border-[#39FF14]/40 hover:text-[#39FF14] hover:shadow-[0_0_20px_rgba(57,255,20,0.2)] disabled:opacity-60"
              >
                <History size={16} aria-hidden="true" />
                {fetching ? "Getting it\u2026" : "Show older news"}
              </button>
            )
          )}
        </div>
      </div>
    </main>
  );
}

/** Hosts can see the page the way everyone else does. */
function ViewSwitch({ asPlayer, onChange }: { asPlayer: boolean; onChange: (asPlayer: boolean) => void }) {
  const choice = (label: string, on: boolean, value: boolean, Icon: LucideIcon) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(value)}
      className={`inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-bold transition-colors ${on ? "bg-cyan-400/15 text-cyan-200" : "text-white/60 hover:text-white"}`}
    >
      <Icon size={14} aria-hidden="true" /> {label}
    </button>
  );
  return (
    <div className="flex gap-1 rounded-xl border border-white/10 bg-black/25 p-1 sm:max-w-sm">
      {choice("Host news", !asPlayer, false, Lock)}
      {choice("As a player", asPlayer, true, Eye)}
    </div>
  );
}

/** The newest day, already open: the page's front-page story. */
function Latest({ day, version, hostView }: { day: ChangelogDay; version: string; hostView: boolean }) {
  return (
    <article className="rise-in rounded-2xl border border-[#39FF14]/30 bg-[radial-gradient(120%_90%_at_0%_0%,rgba(57,255,20,0.14),rgba(255,255,255,0.04)_55%)] p-4 shadow-[0_0_32px_rgba(57,255,20,0.08)] md:p-6">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/70">
        <span className="rounded-md bg-[#39FF14] px-2 py-0.5 text-xs font-black uppercase tracking-wider text-black">Latest</span>
        {sayDay(day.date)}
      </p>
      <h2 className="mt-2.5 text-2xl font-black leading-tight tracking-tight text-balance md:text-3xl">{dayHeadline(day)}</h2>
      {day.summaries.length > 1 && <p className="mt-1.5 text-sm text-white/70 text-pretty md:text-base">Also: {alsoLine(day)}</p>}
      <div className="mt-5">
        <Items items={day.items} hostView={hostView} />
      </div>
      <p className="mt-5 border-t border-white/10 pt-3 text-xs text-white/55">You&apos;re on version {version}.</p>
    </article>
  );
}

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

function alsoLine(day: ChangelogDay): string {
  const rest = day.summaries.slice(1, 4).map(lowerFirst);
  const more = day.summaries.length - 1 - rest.length;
  return `${rest.join("; ")}${more > 0 ? `; and ${more} more` : ""}.`;
}

function Days({ days, hostView }: { days: ChangelogDay[]; hostView: boolean }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {days.map((day) => (
        <li key={day.date}>
          <Fold
            title={dayHeadline(day)}
            above={sayDay(day.date)}
            below={dayCounts(day.items)}
          >
            <Items items={day.items} hostView={hostView} />
          </Fold>
        </li>
      ))}
    </ul>
  );
}

function Month({ month, startOpen, hostView }: { month: ChangelogMonth; startOpen: boolean; hostView: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <section>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="mb-3 flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-black uppercase tracking-[0.16em] text-white/70 transition-colors hover:text-[#39FF14]"
        >
          {startOpen ? `Earlier in ${month.label}` : month.label}
          <span className="flex items-center gap-2 text-xs font-medium normal-case tracking-normal text-white/55">
            {month.days.length} {month.days.length === 1 ? "day" : "days"}
            <ChevronDown size={18} aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`} />
          </span>
        </button>
      </h2>
      {open && <Days days={month.days} hostView={hostView} />}
    </section>
  );
}

function Fold({ title, above, below, children }: { title: string; above: string; below: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rounded-2xl border transition-colors ${open ? "border-[#39FF14]/25 bg-white/[0.06]" : "border-white/10 bg-white/[0.04] hover:border-[#39FF14]/30"}`}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-white/60">{above}</span>
          <span className={`mt-0.5 block text-base font-bold leading-snug text-white ${open ? "" : "line-clamp-2"}`}>{title}</span>
          <span className="mt-1 block text-xs text-white/60">{below}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-white/55 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="px-4 pb-4 pt-1">{children}</div>}
    </div>
  );
}

/** What changed: anything new first, then what's better, then what's fixed. */
function Items({ items, hostView }: { items: ChangelogItem[]; hostView: boolean }) {
  const byType = groupItemsByType(items);
  return (
    <div className="space-y-5">
      {TYPE_ORDER.filter((t) => byType[t].length > 0).map((type) => {
        const { icon: Icon, text, disc, row } = LOOKS[type];
        return (
          <section key={type}>
            <h3 className={`mb-2 text-xs font-black uppercase tracking-[0.16em] ${text}`}>{typeLabel(type)}</h3>
            <ul className="space-y-2">
              {byType[type].map((item, i) => (
                <li key={i} className={`flex items-start gap-3 rounded-xl border p-3 ${row}`}>
                  <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${disc}`}>
                    <Icon size={14} />
                  </span>
                  <span className="min-w-0 flex-1">
                    {(item.category || (item.adminOnly && hostView)) && (
                      <span className="mb-0.5 flex flex-wrap items-center gap-x-2 text-xs font-bold text-white/60">
                        {item.category}
                        {item.adminOnly && hostView && (
                          <span className="inline-flex items-center gap-1 text-cyan-300">
                            <Lock size={11} aria-hidden="true" /> Hosts only
                          </span>
                        )}
                      </span>
                    )}
                    <span className="block text-sm leading-relaxed text-white/90 md:text-base">{item.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** The host's own words about what's planned, never anyone's feedback. Empty if it can't be read. */
function useComingUp(): ComingUpItem[] {
  const [items, setItems] = useState<ComingUpItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    createSupabaseBrowserClient().rpc("coming_up").then(({ data, error }) => {
      if (!cancelled && !error) setItems(parseComingUp(data));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return items;
}

function ComingUp({ items }: { items: ComingUpItem[] }) {
  const inOrder = [...items].sort((a, b) => Number(b.status === "in_progress") - Number(a.status === "in_progress"));
  return (
    <section aria-labelledby="coming-up" className="rise-in rounded-2xl border border-dashed border-amber-300/35 bg-amber-300/[0.05] p-4 md:p-5">
      <h2 id="coming-up" className="text-lg font-black tracking-tight text-white">Coming up</h2>
      <p className="mt-0.5 text-sm text-white/65">From your feedback. Not ready yet.</p>
      <ul className="mt-3 space-y-2">
        {inOrder.map((item, i) => {
          const now = item.status === "in_progress";
          const Icon = now ? Hammer : CalendarClock;
          return (
            <li key={i} className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/20 p-3">
              <span aria-hidden="true" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-400/15 text-amber-300">
                <Icon size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="mb-0.5 block text-xs font-bold text-amber-200/90">{now ? "Being worked on" : "Planned"}</span>
                <span className="block text-sm leading-relaxed text-white/90 md:text-base">{item.note}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
