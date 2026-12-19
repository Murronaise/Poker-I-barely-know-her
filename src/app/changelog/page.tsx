"use client";

import { useState, useEffect, useMemo } from "react";
import { Zap, Bug, Lightbulb, AlertTriangle, History, Lock, Eye, EyeOff, ChevronDown, Hammer, CalendarClock } from "lucide-react";
import CollapsibleSection from "@/components/CollapsibleSection";
import {
  changelog,
  groupItemsByType,
  groupItemsByCategory,
  summariseCounts,
  typeLabel,
  TYPE_ORDER,
  filterChangelogForViewer,
  type ReleaseKind,
  groupChangelogByMonth,
  type ChangelogItemType,
  type ChangelogItem,
  type ChangelogDay,
  type ChangelogMonth,
} from "@/lib/changelog";
import { motion } from "framer-motion";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { lookupIsAdmin } from "@/lib/auth";
import BackLink from "@/components/BackLink";
import { parseComingUp, type ComingUpItem } from "@/lib/feedback";

const typeConfig: Record<
  ChangelogItemType,
  { icon: typeof Zap; color: string; bg: string; border: string }
> = {
  feature:     { icon: Zap,             color: "text-[#39FF14]",   bg: "bg-[#39FF14]/10",  border: "border-[#39FF14]/20" },
  improvement: { icon: Lightbulb,       color: "text-cyan-400",    bg: "bg-cyan-400/10",   border: "border-cyan-400/20" },
  fix:         { icon: Bug,             color: "text-yellow-400",  bg: "bg-yellow-400/10", border: "border-yellow-400/20" },
  breaking:    { icon: AlertTriangle,   color: "text-red-400",     bg: "bg-red-400/10",    border: "border-red-400/20" },
};

export default function ChangelogPage() {
  const supabase = createSupabaseBrowserClient();
  const [iAmAdmin, setIAmAdmin] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  // Admins can flip this off to preview the page exactly as a player sees it.
  const [previewAsPlayer, setPreviewAsPlayer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const resolve = async () => {
      const { data } = await supabase.auth.getUser();
      const email = data.user?.email;
      if (!email) {
        if (!cancelled) {
          setIAmAdmin(false);
          setAuthResolved(true);
        }
        return;
      }
      const admin = await lookupIsAdmin(supabase, email);
      if (!cancelled) {
        setIAmAdmin(admin);
        setAuthResolved(true);
      }
    };
    resolve();
    return () => { cancelled = true; };
  }, [supabase]);

  // "Coming up": the host's own words about what's planned or in progress.
  // Comes from a database function that never returns anyone's actual feedback.
  // If it can't be read (or isn't set up yet) the section simply doesn't show.
  const [comingUp, setComingUp] = useState<ComingUpItem[]>([]);
  useEffect(() => {
    let cancelled = false;
    supabase.rpc("coming_up").then(({ data, error }) => {
      if (!cancelled && !error) setComingUp(parseComingUp(data));
    });
    return () => { cancelled = true; };
  }, [supabase]);

  // Effective admin view = real admin status AND not previewing as player.
  const showAdminItems = iAmAdmin && !previewAsPlayer;

  const visibleEntries = useMemo(
    () => filterChangelogForViewer(changelog, showAdminItems),
    [showAdminItems],
  );

  // Months (newest first), each holding its release days with same-day
  // versions already merged into one entry.
  const months = useMemo(() => groupChangelogByMonth(visibleEntries), [visibleEntries]);

  // On phones the site's top bar scrolls with the page and sticks at the top,
  // so the month headers need to stick just beneath it. On desktop the bar sits
  // outside the scrolling area (which has 20px of top padding that the header
  // must cover, hence -20), so they stick right at the top.
  //
  // The bar's height is watched live rather than read once: arriving from the
  // phone menu means the bar is still tall while the menu folds away, and a
  // one-off reading left the header pinned partway down the screen. The open
  // menu panel is left out of the height so the header doesn't jump when the
  // menu opens.
  const [stickyTop, setStickyTop] = useState(-20);
  useEffect(() => {
    const nav = document.querySelector("nav");
    const update = () => {
      const desktop = window.matchMedia("(min-width: 768px)").matches;
      if (desktop || !nav) {
        setStickyTop(-20);
        return;
      }
      const menu = document.getElementById("mobile-nav");
      const barHeight = nav.getBoundingClientRect().height - (menu?.getBoundingClientRect().height ?? 0);
      setStickyTop(Math.round(barHeight));
    };
    update();
    window.addEventListener("resize", update);
    const observer = nav ? new ResizeObserver(update) : null;
    if (nav) observer?.observe(nav);
    return () => {
      window.removeEventListener("resize", update);
      observer?.disconnect();
    };
  }, []);

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-3xl mx-auto">
        <BackLink fallbackHref="/" fallbackLabel="Dashboard" className="mb-6" />

        {/* Title */}
        <div className="flex items-center gap-3 mb-8">
          <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20">
            <History className="text-[#39FF14]" size={22} />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              What&apos;s New
            </h1>
            <p className="text-white/50 text-base mt-2">Version history and release notes</p>
          </div>
          {authResolved && iAmAdmin && (
            <button
              onClick={() => setPreviewAsPlayer((v) => !v)}
              className={`inline-flex items-center gap-1.5 text-xs font-black tracking-widest uppercase rounded px-2 py-1 border transition-colors shrink-0 ${
                showAdminItems
                  ? "text-cyan-400 bg-cyan-400/10 border-cyan-400/30 hover:bg-cyan-400/20"
                  : "text-yellow-400 bg-yellow-400/10 border-yellow-400/30 hover:bg-yellow-400/20"
              }`}
              title={showAdminItems ? "Click to preview as a player" : "Click to switch back to admin view"}
            >
              {showAdminItems ? <Lock size={10} /> : <Eye size={10} />}
              <span className="hidden sm:inline">
                {showAdminItems ? "Admin View" : "Player Preview"}
              </span>
              <span className="sm:hidden">
                {showAdminItems ? "Admin" : "Preview"}
              </span>
            </button>
          )}
        </div>

        {/* Player-preview banner — visible only to admins who toggled it on,
            so it's always obvious you're seeing the filtered view. */}
        {iAmAdmin && previewAsPlayer && (
          <div className="bg-yellow-400/10 border border-yellow-400/30 rounded-2xl p-4 mb-4 flex items-center gap-3">
            <EyeOff size={16} className="text-yellow-400 shrink-0" />
            <p className="text-sm text-yellow-400/90 font-semibold flex-1 min-w-0">
              Previewing as a player — admin-only items are hidden.
            </p>
            <button
              onClick={() => setPreviewAsPlayer(false)}
              className="text-xs font-black tracking-widest uppercase text-yellow-400 hover:text-yellow-300 transition-colors shrink-0"
            >
              Exit
            </button>
          </div>
        )}

        {/* Entries */}
        <div className="flex flex-col gap-4">
          {comingUp.length > 0 && <ComingUp items={comingUp} />}
          {authResolved && visibleEntries.length === 0 && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6 text-center">
              <p className="text-sm font-bold tracking-widest uppercase text-white/50">
                No public updates yet
              </p>
              <p className="text-xs text-white/50 mt-2">
                Check back after the next release.
              </p>
            </div>
          )}
          {months.map((month, monthIdx) => (
            <MonthGroup
              key={month.key}
              month={month}
              // Only the newest month starts open; older months are one tap away.
              defaultOpen={monthIdx === 0}
              stickyTop={stickyTop}
            >
              {month.days.map((day, dayIdx) => (
                <DayEntry
                  key={day.date}
                  day={day}
                  isLatest={monthIdx === 0 && dayIdx === 0}
                  showAdminBadge={showAdminItems}
                />
              ))}
            </MonthGroup>
          ))}
        </div>

        {/* Footer */}
        <div className="mt-12 pt-8 border-t border-white/5">
          <p className="text-sm text-white/40 text-center">
            Built with precision for your poker sessions. Updates released regularly.
          </p>
        </div>
      </div>
    </main>
  );
}

/** What's in progress and what's planned, in the host's own words. Hidden when there's nothing. */
function ComingUp({ items }: { items: ComingUpItem[] }) {
  const groups = [
    { status: "in_progress" as const, label: "In progress", icon: Hammer, tone: "text-orange-300", chip: "bg-orange-400/10 border-orange-400/25" },
    { status: "planned" as const, label: "Planned", icon: CalendarClock, tone: "text-yellow-300", chip: "bg-yellow-400/10 border-yellow-400/25" },
  ];
  return (
    <section aria-labelledby="coming-up-heading" className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <h2 id="coming-up-heading" className="text-sm md:text-base font-black tracking-widest uppercase text-white">
        Coming up
      </h2>
      <p className="text-xs text-white/50 mt-1">What the host is working on, from your feedback.</p>
      <div className="mt-4 space-y-4">
        {groups.map(({ status, label, icon: Icon, tone, chip }) => {
          const list = items.filter((i) => i.status === status);
          if (list.length === 0) return null;
          return (
            <div key={status}>
              <div className={`flex items-center gap-2 mb-2 ${tone}`}>
                <Icon size={14} aria-hidden="true" />
                <h3 className="text-xs font-black tracking-widest uppercase">{label} ({list.length})</h3>
                <div className="flex-1 h-px bg-white/5" />
              </div>
              <ul className="space-y-2">
                {list.map((item, idx) => (
                  <li key={`${status}-${idx}`} className={`px-3 py-2 rounded-md border text-sm text-white/85 leading-relaxed ${chip}`}>
                    {item.note}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** "v2.12.59", or "v2.12.20 – v2.12.49" when several versions shipped that day. */
function versionLabel(versions: string[]): string {
  const newest = versions[0];
  const oldest = versions[versions.length - 1];
  return versions.length === 1 ? `v${newest}` : `v${oldest} – v${newest}`;
}

/**
 * One month of releases behind a sticky header. The header stays pinned while
 * you scroll through that month, and tapping it folds the whole month away.
 */
function MonthGroup({
  month, defaultOpen, stickyTop, children,
}: {
  month: ChangelogMonth;
  defaultOpen: boolean;
  stickyTop: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = `changelog-month-${month.key}`;

  return (
    <section>
      <h2 className="sticky z-20 m-0" style={{ top: stickyTop }}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={bodyId}
          className="w-full min-h-11 flex items-center justify-between gap-3 px-4 py-2 rounded-xl border border-white/10 bg-[#0E1117]/95 backdrop-blur-xl hover:bg-[#161b24] transition-colors select-none"
        >
          <span className="text-sm md:text-base font-black tracking-widest uppercase text-white truncate">
            {month.label}
          </span>
          <span className="flex items-center gap-3 shrink-0">
            <span className="text-xs text-white/50 tracking-widest uppercase">
              {month.releaseCount} {month.releaseCount === 1 ? "release" : "releases"}
            </span>
            <ChevronDown
              size={18}
              aria-hidden="true"
              className={`text-white/40 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </span>
        </button>
      </h2>
      {open && (
        <div id={bodyId} className="flex flex-col gap-4 mt-4">
          {children}
        </div>
      )}
    </section>
  );
}

/** One release day: every version shipped that day merged under a single date. */
function DayEntry({
  day, isLatest, showAdminBadge,
}: {
  day: ChangelogDay;
  isLatest: boolean;
  showAdminBadge: boolean;
}) {
  const categoryGroups = groupItemsByCategory(day.items);
  const hasCategories = categoryGroups.some((g) => g.name !== null);
  const merged = day.versions.length > 1;
  const counts = summariseCounts(day.items);
  const versions = versionLabel(day.versions);
  // A merged day can have a lot of taglines; list them only while it stays short.
  const tagline = merged
    ? day.summaries.length > 0 && day.summaries.length <= 4 ? day.summaries.join(" · ") : null
    : day.summaries[0] ?? null;

  return (
    <CollapsibleSection
      title={day.date}
      defaultOpen={false}
      subtitle={
        // The "Latest" tag sits in the badge row, not beside the date, so the
        // newest day's date lines up with the days below it on a phone.
        <span className="flex flex-wrap items-center gap-1.5">
          {isLatest && (
            <span className="text-xs font-black tracking-widest uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/30 rounded px-1.5 py-0.5 shrink-0">
              Latest
            </span>
          )}
          <ReleaseKindBadges day={day} />
        </span>
      }
      rightSlot={
        <div className="hidden sm:flex flex-col items-end gap-0.5 text-right">
          <span className="text-xs font-mono text-white/40 uppercase tracking-widest">
            {versions}
            {merged && ` · ${day.versions.length} releases`}
          </span>
          <span className="text-xs text-white/50 tracking-widest uppercase">{counts}</span>
        </div>
      }
    >
      {/* Summary tagline(s) */}
      {tagline && (
        <p className="text-sm text-white/60 italic mb-4 -mt-1">{tagline}</p>
      )}

      {/* Mobile-only version strip — stacked, not side-by-side: a long
          version range ("v2.12.126 – v2.12.137 · 11 releases") squeezed into
          half the row alongside the counts wrapped into cramped, uneven
          lines. Full-width lines give each enough room to stay on one. */}
      <div className="sm:hidden flex flex-col gap-1 text-xs tracking-widest uppercase text-white/50 mb-3 pb-3 border-b border-white/5">
        <span className="font-mono">
          {versions}
          {merged && ` · ${day.versions.length} releases`}
        </span>
        <span>{counts}</span>
      </div>

      {/* Items grouped by category, then by type within each */}
      <div className="space-y-6">
        {categoryGroups.map((group) => (
          <CategorySection
            key={group.name ?? "_uncategorised"}
            name={group.name}
            items={group.items}
            showCategoryHeader={hasCategories && group.name !== null}
            showAdminBadge={showAdminBadge}
          />
        ))}
      </div>
    </CollapsibleSection>
  );
}

/**
 * A day with one release gets a plain "Major" or "Minor"; a day with several
 * shows how many of each ("12 Major", "32 Minor"), since a busy day almost
 * always contains at least one major release.
 */
function ReleaseKindBadges({ day }: { day: ChangelogDay }) {
  const single = day.majorCount + day.minorCount === 1;
  return (
    <>
      {day.majorCount > 0 && <ReleaseKindBadge kind="major" count={single ? undefined : day.majorCount} />}
      {day.minorCount > 0 && <ReleaseKindBadge kind="minor" count={single ? undefined : day.minorCount} />}
    </>
  );
}

/**
 * "Major" (something new was added) in the cyan accent (neon green is taken by
 * "Latest"), "Minor" (only fixes and improvements) in a quiet neutral so it
 * doesn't compete with it.
 */
function ReleaseKindBadge({ kind, count }: { kind: ReleaseKind; count?: number }) {
  const major = kind === "major";
  return (
    <span
      title={major ? "Added something new or changed how the app works" : "Only fixes and small improvements"}
      className={`text-xs font-black tracking-widest uppercase rounded px-1.5 py-0.5 border shrink-0 ${
        major
          ? "text-cyan-300 bg-cyan-400/10 border-cyan-400/30 shadow-[0_0_8px_rgba(34,211,238,0.25)]"
          : "text-white/60 bg-white/5 border-white/15"
      }`}
    >
      {count !== undefined && `${count} `}
      {major ? "Major" : "Minor"}
    </span>
  );
}

function CategorySection({
  name, items, showCategoryHeader, showAdminBadge,
}: {
  name: string | null;
  items: ChangelogItem[];
  showCategoryHeader: boolean;
  showAdminBadge: boolean;
}) {
  const grouped = groupItemsByType(items);

  return (
    <section>
      {showCategoryHeader && name && (
        <h3 className="text-sm md:text-base font-black tracking-tight uppercase text-white mb-3 pb-2 border-b border-white/10">
          {name}
        </h3>
      )}

      <div className="space-y-4">
        {TYPE_ORDER.map((type) => {
          const typeItems = grouped[type];
          if (typeItems.length === 0) return null;
          const config = typeConfig[type];
          const Icon = config.icon;

          return (
            <div key={type}>
              <div className={`flex items-center gap-2 mb-2 ${config.color}`}>
                <Icon size={14} />
                <h4 className="text-xs font-black tracking-widest uppercase">
                  {typeLabel(type)} ({typeItems.length})
                </h4>
                <div className="flex-1 h-px bg-white/5" />
              </div>
              <ul className="space-y-2">
                {typeItems.map((item, itemIdx) => (
                  <motion.li
                    key={itemIdx}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(itemIdx, 10) * 0.03 }}
                    className={`flex items-start gap-3 px-3 py-2 rounded-md ${config.bg} border ${config.border}`}
                  >
                    <span className={`mt-1.5 w-1 h-1 rounded-full ${config.color.replace("text-", "bg-")} shrink-0`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white/85 leading-relaxed">{item.text}</p>
                      {item.adminOnly && showAdminBadge && (
                        <span className="inline-flex items-center gap-1 mt-1.5 text-xs font-bold tracking-widest uppercase text-cyan-400/80">
                          <Lock size={9} />
                          Admin only — hidden from players
                        </span>
                      )}
                    </div>
                  </motion.li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
