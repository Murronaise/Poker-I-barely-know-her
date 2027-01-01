"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUp, CalendarClock, ChevronDown, Eye, Hammer, History, Lock, Sparkles, Wrench, type LucideIcon } from "@/components/icons";
import { toast } from "sonner";
import BackLink from "@/components/BackLink";
import { ROW } from "@/components/vault/Row";
import { PLAIN, choice } from "@/components/vault/kit";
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

const LOOKS: Record<ChangelogItemType, { icon: LucideIcon; text: string }> = {
  feature: { icon: Sparkles, text: "text-[#7DFF62]" },
  improvement: { icon: ArrowUp, text: "text-[#E8C98F]" },
  fix: { icon: Wrench, text: "text-white" },
  breaking: { icon: History, text: "text-[#FF9F2E]" },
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
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-auto">
      <div className="mx-auto w-full max-w-[520px] px-5 pb-12 pt-3">
        <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-3" />
        <h1 className="text-[26px] font-bold leading-tight">What’s New</h1>
        <p className="mt-1.5 text-[17px] leading-snug text-[#C9C4B8]">What’s been added, made better and fixed.</p>

        <div className="mt-5 flex flex-col gap-6">
          {isAdmin && <ViewSwitch asPlayer={asPlayer} onChange={setAsPlayer} />}
          {latest && <Latest key={latest.date} day={latest} version={recent[0].version} hostView={hostView} />}
          {comingUp.length > 0 && <ComingUp items={comingUp} />}

          {others.length > 0 && (
            <section aria-labelledby="lately">
              <h2 id="lately" className="text-[19px] font-bold">Lately</h2>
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
                className={PLAIN}
              >
                <History size={20} aria-hidden="true" />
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
  const pick = (label: string, on: boolean, value: boolean, Icon: LucideIcon) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(value)}
      className={`${choice(on)} inline-flex items-center justify-center gap-2 px-3`}
    >
      <Icon size={18} aria-hidden="true" /> {label}
    </button>
  );
  return (
    <div className="grid grid-cols-2 gap-2">
      {pick("Host news", !asPlayer, false, Lock)}
      {pick("As a player", asPlayer, true, Eye)}
    </div>
  );
}

/** The newest day, already open: the page's front-page story. */
function Latest({ day, version, hostView }: { day: ChangelogDay; version: string; hostView: boolean }) {
  return (
    <article className="border-y border-[#93692F] py-5">
      <p className="text-[15px] font-semibold text-[#E8C98F]">
        Latest, {sayDay(day.date)}
      </p>
      <h2 className="mt-1 text-[22px] font-bold leading-tight text-balance">{dayHeadline(day)}</h2>
      {day.summaries.length > 1 && <p className="mt-1.5 text-[17px] leading-snug text-[#C9C4B8] text-pretty">Also: {alsoLine(day)}</p>}
      <div className="mt-5">
        <Items items={day.items} hostView={hostView} />
      </div>
      <p className="mt-4 text-[14px] text-[#C9C4B8]">You&apos;re on version {version}.</p>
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
    <ul>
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
          className="flex min-h-12 w-full items-center justify-between gap-3 text-left text-[19px] font-bold transition-colors hover:text-[#7DFF62]"
        >
          {startOpen ? `Earlier in ${month.label}` : month.label}
          <span className="flex items-center gap-2 text-[15px] font-medium text-[#C9C4B8]">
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
    <div className={open ? "border-b border-white/[0.08]" : ""}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`${ROW} ${open ? "!border-transparent" : ""}`}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-[#C9C4B8]">{above}</span>
          <span className={`mt-0.5 block text-[17px] font-bold leading-snug text-white ${open ? "" : "line-clamp-2"}`}>{title}</span>
          <span className="mt-1 block text-[15px] text-[#C9C4B8]">{below}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-white/55 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="pb-5 pt-1">{children}</div>}
    </div>
  );
}

/** What changed: anything new first, then what's better, then what's fixed. */
function Items({ items, hostView }: { items: ChangelogItem[]; hostView: boolean }) {
  const byType = groupItemsByType(items);
  return (
    <div className="space-y-5">
      {TYPE_ORDER.filter((t) => byType[t].length > 0).map((type) => {
        const { icon: Icon, text } = LOOKS[type];
        return (
          <section key={type}>
            <h3 className={`flex items-center gap-2 text-[17px] font-bold ${text}`}><Icon size={20} aria-hidden="true" />{typeLabel(type)}</h3>
            <ul>
              {byType[type].map((item, i) => (
                <li key={i} className="border-b border-white/[0.08] py-3 last:border-0">
                    {(item.category || (item.adminOnly && hostView)) && (
                      <span className="mb-0.5 flex flex-wrap items-center gap-x-3 text-[14px] font-semibold text-[#C9C4B8]">
                        {item.category}
                        {item.adminOnly && hostView && (
                          <span className="inline-flex items-center gap-1 text-[#E8C98F]">
                            <Lock size={15} aria-hidden="true" /> Hosts only
                          </span>
                        )}
                      </span>
                    )}
                    <span className="block text-[17px] leading-snug">{item.text}</span>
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
    <section aria-labelledby="coming-up">
      <h2 id="coming-up" className="text-[19px] font-bold">Coming up</h2>
      <p className="text-[15px] text-[#C9C4B8]">From your feedback. Not ready yet.</p>
      <ul>
        {inOrder.map((item, i) => {
          const now = item.status === "in_progress";
          const Icon = now ? Hammer : CalendarClock;
          return (
            <li key={i} className="flex items-start gap-3.5 border-b border-white/[0.08] py-3">
              <Icon size={27} className="shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold text-[#FF9F2E]">{now ? "Being worked on" : "Planned"}</span>
                <span className="block text-[17px] leading-snug">{item.note}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
