"use client";

import { getSignedInUser } from "@/lib/supabase/current-user";
import Link, { usePathname, useRouter } from "@/lib/groups/nav";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Menu, X, LogOut, UserCircle, Shield, ChevronDown, Settings, Sparkles, Download, Trophy, BarChart3, Swords, BookOpen, MessageSquarePlus,
  type LucideIcon,
} from "@/components/icons";
import { setLiveGameId } from "@/lib/live-game-store";
import { setOfflineResumeGameId } from "@/lib/offline-resume";
import { shouldNoteTable } from "@/lib/live-game-link";
import { FestiveLights, NightHat } from "@/components/festive/Festive";
import { useLiveGameLink, useLiveGameViewer } from "@/lib/use-live-game-link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { onProfileUpdated } from "@/lib/profile-events";
import { profileSlug } from "@/lib/registered-players";
import PlayerAvatar from "@/components/PlayerAvatar";
import FeedbackSheet from "@/components/FeedbackSheet";
import GroupNotices from "@/components/groups/GroupNotices";
import GroupSwitcher from "@/components/groups/GroupSwitcher";
import { forgetMyGroups } from "@/components/groups/use-my-groups";
import { forgetGroup } from "@/lib/groups/last";
import { willSlide } from "@/components/PageMoves";
import { askToConfirm, logOutQuestion } from "@/components/ConfirmDialog";
import { hasNoRealEmail } from "@/lib/no-email";
import { unregisterThisBrowser } from "@/lib/web-push-client";
import { useTrackNavigation } from "@/lib/nav-history";
import { forgetPages } from "@/lib/use-remembered";
import { forgetTableOnPhone, keepTableOnPhone } from "@/lib/no-signal";
import { noteTap } from "@/lib/page-moves";
import { escapeIlike } from "@/lib/sql-escape";

const links = [
  { href: "/", label: "Home" },
  { href: "/games", label: "Games" },
  { href: "/games/poll", label: "Polls" },
  { href: "/players", label: "Players" },
  { href: "/leaderboards", label: "Leaderboards" },
  { href: "/stats", label: "Stats" },
];

// Secondary pages: in the account dropdown on desktop and under "More" in
// the phone menu. Changelog moved here from the top bar to make room for
// Stats, which previously had no menu entry at all.
type MenuLink = { href: string; label: string; icon: LucideIcon };
const secondaryLinks: MenuLink[] = [
  { href: "/rivals", label: "Rivals", icon: Swords },
  { href: "/how-it-works", label: "How it works", icon: BookOpen },
  { href: "/changelog", label: "What's New", icon: Sparkles },
  { href: "/install", label: "Install the App", icon: Download },
];
const ADMIN_LINK: MenuLink = { href: "/admin", label: "Admin tools", icon: Shield };

// On phones these destinations live in the <BottomTabBar>, so the hamburger
// menu only lists the rest (plus the account items).
const TAB_BAR_HREFS = new Set(["/", "/games", "/games/poll", "/players"]);
const MORE_ICONS: Record<string, LucideIcon> = { "/leaderboards": Trophy, "/stats": BarChart3 };
const mobileMenuLinks: MenuLink[] = [
  ...links
    .filter((l) => !TAB_BAR_HREFS.has(l.href))
    .map((l) => ({ ...l, icon: MORE_ICONS[l.href] ?? Sparkles })),
  ...secondaryLinks,
];

type CurrentUser = { id: string; email?: string };

export default function NavBar() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const supabase = createSupabaseBrowserClient();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [iAmAdmin, setIAmAdmin] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  // Feeds the smart "Back to …" links (<BackLink>) on every sub-page.
  useTrackNavigation();

  // Pull the player_name + admin status + avatar for the navbar chip. The
  // avatar comes from the public `players` table (separate from `users`)
  // because that's where the historical-game roster is stored.
  const refreshProfile = useCallback(
    async (email?: string | null) => {
      if (!email) {
        setPlayerName("");
        setAvatarUrl(null);
        setIAmAdmin(false);
        return;
      }
      const { data } = await supabase
        .from("users")
        .select("player_name, is_admin")
        .eq("email", email)
        .maybeSingle();
      const name = data?.player_name ?? "";
      setPlayerName(name);
      setIAmAdmin(data?.is_admin === true);
      if (data?.is_admin === true) keepTableOnPhone();

      if (name) {
        const { data: playerRow } = await supabase
          .from("players")
          .select("avatar_url")
          .ilike("name", escapeIlike(name))
          .maybeSingle();
        setAvatarUrl(playerRow?.avatar_url ?? null);
      } else {
        setAvatarUrl(null);
      }
    },
    [supabase],
  );

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        const me = await getSignedInUser(supabase);
        if (cancelled) return;
        setUser(me);
        await refreshProfile(me?.email);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    init();

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      // init() above already handled the session we started with; reacting
      // to INITIAL_SESSION too fetched the profile twice on every page load.
      if (event === "INITIAL_SESSION") return;
      const next = session?.user
        ? { id: session.user.id, email: session.user.email }
        : null;
      if (!next) {
        forgetPages();
        forgetMyGroups();
        forgetGroup();
        forgetTableOnPhone();
      }
      setUser(next);
      refreshProfile(next?.email);
    });

    const offProfile = onProfileUpdated(() => {
      getSignedInUser(supabase).then((me) => refreshProfile(me?.email));
    });

    return () => {
      cancelled = true;
      authListener?.subscription.unsubscribe();
      offProfile();
    };
  }, [supabase, refreshProfile]);

  // Close user menu when clicking outside
  useEffect(() => {
    if (!showUserMenu) return;
    const close = () => setShowUserMenu(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [showUserMenu]);

  const handleLogout = async () => {
    if (!(await askToConfirm(logOutQuestion(user?.email)))) return;
    await unregisterThisBrowser();
    await supabase.auth.signOut();
    setUser(null);
    setPlayerName("");
    setAvatarUrl(null);
    router.push("/");
    router.refresh();
  };

  const liveGameIdInUrl = (() => {
    const match = pathname.match(/^\/games\/([^/]+)$/);
    if (!match) return null;
    // /games/[id] is the live-game route, but other reserved single-segment
    // children share the prefix and would otherwise get stored as a fake live
    // game id (which then made the dashboard show "Join Live Game" linking to
    // /games/poll when the user only opened a poll, not a game).
    const RESERVED = new Set(["create", "poll", "history", "points"]);
    return RESERVED.has(match[1]) ? null : match[1];
  })();

  // Persist the live game id whenever we land on a live game URL so the
  // way back to the table appears immediately. The helper also stamps today's
  // date so a stale id from a previous day is ignored.
  const viewer = useLiveGameViewer();
  const seenTable = useRef<string | null>(null);
  useEffect(() => {
    const seenId = seenTable.current;
    seenTable.current = liveGameIdInUrl;
    if (liveGameIdInUrl && shouldNoteTable({ tableId: liveGameIdInUrl, seenId, viewer })) {
      setLiveGameId(liveGameIdInUrl);
      // Durable mirror (localStorage, not sessionStorage) so the offline
      // page's "Resume live game" button still finds the game after a full
      // app relaunch — see src/lib/offline-resume.ts.
      setOfflineResumeGameId(liveGameIdInUrl);
    }
  }, [liveGameIdInUrl, viewer]);

  // The host goes back to the table; everyone else gets the read-only watch page.
  const live = useLiveGameLink();
  const hosting = live?.role === "host";

  // A link is active if it's the longest prefix-match for the current
  // pathname — without this, "/games" would also light up when on
  // "/games/poll" (both prefix-match), so users would see two tabs active.
  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (pathname !== href && !pathname.startsWith(href + "/")) return false;
    return !links.some(
      (l) => l.href !== href && l.href.startsWith(href + "/") && (pathname === l.href || pathname.startsWith(l.href + "/")),
    );
  };

  const email = hasNoRealEmail(user?.email) ? undefined : user?.email;
  const displayName = playerName || email?.split("@")[0] || "Account";
  const myPage = playerName ? `/profile/${profileSlug(playerName)}` : "/account";

  // Phone menu: tapping anywhere outside it closes it (and that tap doesn't
  // also press whatever was underneath). Escape closes it too.
  const navRef = useRef<HTMLElement>(null);

  // Close on route change. If the new page slides in, the menu slides away with
  // the old one (globals.css), so it goes at once instead of folding up.
  const [menuPath, setMenuPath] = useState(pathname);
  const [menuKey, setMenuKey] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMobileMenuOpen(false);
    if (willSlide(pathname)) setMenuKey(pathname);
  }

  /** A tap in the phone menu. It stays for a page that slides, unless that page is slow to come. */
  const leaveMenu = (href: string) => {
    if (!willSlide(href)) return setMobileMenuOpen(false);
    setTimeout(() => {
      if (window.location.pathname === pathname) setMobileMenuOpen(false);
    }, 250);
  };

  // Close when the viewport reaches the desktop layout (md+).
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = (e: MediaQueryListEvent) => {
      if (e.matches) setMobileMenuOpen(false);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onOutside = (e: Event) => {
      if (navRef.current?.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopPropagation();
      setMobileMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("click", onOutside, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onOutside, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [mobileMenuOpen]);

  return (
    // No entrance fade: the server would send the bar hidden, and it would stay
    // that way until the code arrived.
    <>
    <nav
      ref={navRef}
      data-still="top-bar"
      // safe-pt: in the installed iPhone app the status bar is translucent
      // (appleWebApp black-translucent), so keep the bar's content below it.
      className="sticky top-0 border-b border-white/10 bg-[#070909]/95 md:bg-[#070909]/70 backdrop-blur-xl px-4 md:px-6 xl:px-12 z-50 select-none shrink-0 safe-pt"
    >
      {/* Subtle gradient line at the very top — gives the bar a luxe feel */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#7DFF62]/40 to-transparent opacity-60" aria-hidden="true" />

      <div className="w-full flex items-center justify-between gap-4 py-3">
        {/* ---- Brand ---- */}
        <GroupSwitcher userId={user?.id ?? null}>
        <Link href="/" onClick={() => noteTap("/", "tab")} className="group flex items-center gap-2.5 md:gap-3 shrink-0" aria-label="Poker Tracker, home">
          <span className="relative shrink-0">
            <PokerChip />
            <NightHat />
          </span>
          {/* Tablets: just the chip, or the wordmark pushes Log in off the edge.
              The second copy is the colour shimmer (see .wordmark in globals.css). */}
          <span className="wordmark relative md:max-lg:hidden text-xl md:text-2xl font-black tracking-widest">
            POKER&nbsp;TRACKER
            <span aria-hidden="true">POKER&nbsp;TRACKER</span>
          </span>
        </Link>
        </GroupSwitcher>

        {/* ---- Centre: nav links (desktop) ---- */}
        <div className="hidden md:flex flex-1 items-center justify-center gap-1">
          {links.map((l) => {
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`relative px-3 md:max-xl:px-2 py-1.5 rounded-md text-sm font-bold tracking-wide transition-colors ${
                  active
                    ? "text-[#7DFF62] bg-[#7DFF62]/5"
                    : "text-white/60 hover:text-white hover:bg-white/5"
                }`}
              >
                {l.label}
                {active && (
                  <motion.span
                    layoutId="navActiveDot"
                    className="absolute left-1/2 -bottom-0.5 -translate-x-1/2 w-1 h-1 rounded-full bg-[#7DFF62] shadow-[0_0_6px_rgba(57,255,20,0.8)]"
                  />
                )}
              </Link>
            );
          })}
        </div>

        {/* ---- Right: status chips ---- */}
        <div className="flex items-center gap-2 shrink-0">
          {live && (
            <Link
              href={live.href}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 hover:border-red-500/50 transition-colors"
              title={hosting ? "Back to the live table" : "Watch the game that's on now"}
            >
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
              </span>
              <span className="text-sm font-black text-red-400">
                Live
              </span>
            </Link>
          )}

          {!loading && (
            <>
              {user ? (
                <div className="relative hidden md:block">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowUserMenu(!showUserMenu);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={showUserMenu}
                    className={`flex items-center gap-2 pl-1 pr-2.5 py-1 rounded-full border transition-colors group ${
                      showUserMenu
                        ? "bg-[#7DFF62]/15 border-[#7DFF62]/50"
                        : "bg-white/5 border-white/10 hover:bg-[#7DFF62]/10 hover:border-[#7DFF62]/40"
                    }`}
                  >
                    <PlayerAvatar
                      name={displayName}
                      avatarUrl={avatarUrl}
                      size={28}
                      className="rounded-full border border-white/20 shrink-0"
                    />
                    <span className={`text-sm font-black max-w-[120px] md:max-xl:max-w-16 truncate transition-colors ${
                      showUserMenu ? "text-[#7DFF62]" : "text-white/80 group-hover:text-[#7DFF62]"
                    }`}>
                      {displayName}
                    </span>
                    {iAmAdmin && (
                      <Shield
                        size={12}
                        className={`shrink-0 transition-colors ${showUserMenu ? "text-[#7DFF62]" : "text-cyan-400/80"}`}
                        aria-label="Admin"
                      />
                    )}
                    <ChevronDown
                      size={12}
                      aria-hidden="true"
                      className={`text-white/55 transition-transform ${showUserMenu ? "rotate-180 text-[#7DFF62]" : ""}`}
                    />
                  </button>

                  <AnimatePresence>
                    {showUserMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        transition={{ duration: 0.15 }}
                        className="absolute right-0 mt-2 w-56 bg-[#070909] border border-white/15 rounded-xl shadow-[0_8px_30px_rgba(0,0,0,0.6)] z-40 overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="px-4 py-3 bg-white/[0.03] border-b border-white/10 flex items-center gap-3">
                          <PlayerAvatar
                            name={displayName}
                            avatarUrl={avatarUrl}
                            size={36}
                            className="rounded-full border border-white/20 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-black text-white truncate">{displayName}</p>
                            {email && <p className="text-xs text-white/55 truncate">{email}</p>}
                          </div>
                        </div>
                        <Link
                          href={myPage}
                          className="flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white/80 hover:text-white hover:bg-white/5 transition-colors"
                          onClick={() => setShowUserMenu(false)}
                        >
                          <UserCircle size={14} />
                          Profile
                        </Link>
                        {[
                          { href: "/account", label: "Me", icon: Settings },
                          ...(iAmAdmin ? [ADMIN_LINK] : []),
                          ...secondaryLinks,
                        ].map(({ href, label, icon: Icon }) => (
                          <Link
                            key={href}
                            href={href}
                            className={`flex items-center gap-2 px-4 py-3 text-sm font-semibold transition-colors ${
                              href === ADMIN_LINK.href
                                ? "text-cyan-400/90 hover:text-cyan-300 hover:bg-cyan-400/10"
                                : "text-white/80 hover:text-white hover:bg-white/5"
                            }`}
                            onClick={() => setShowUserMenu(false)}
                          >
                            <Icon size={14} />
                            {label}
                          </Link>
                        ))}
                        <button
                          onClick={() => {
                            setShowUserMenu(false);
                            setFeedbackOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white/80 hover:text-white hover:bg-white/5 transition-colors text-left"
                        >
                          <MessageSquarePlus size={14} />
                          Send feedback
                        </button>
                        <div className="border-t border-white/10" />
                        <button
                          onClick={() => {
                            setShowUserMenu(false);
                            handleLogout();
                          }}
                          className="w-full flex items-center gap-2 px-4 py-3 text-sm font-semibold text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors text-left"
                        >
                          <LogOut size={14} />
                          Log out
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Link
                  href="/login"
                  className="hidden md:inline-flex items-center px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs font-black text-white/70 hover:text-[#7DFF62] hover:border-[#7DFF62]/40 hover:bg-[#7DFF62]/5 transition-colors"
                >
                  Log in
                </Link>
              )}
            </>
          )}

          {/* Mobile hamburger */}
          <button
            className="md:hidden text-white/70 hover:text-[#7DFF62] transition-colors inline-flex items-center justify-center w-11 h-11 -mr-2"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav"
          >
            {mobileMenuOpen ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      <AnimatePresence key={menuKey}>
        {mobileMenuOpen && (
          <motion.div
            id="mobile-nav"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden overflow-hidden -mx-4 px-4 bg-[#070909]"
          >
            <div className="py-3 border-t border-white/10 flex flex-col gap-1">
              {!loading && user && (
                <div className="flex items-center justify-between gap-2 px-2 -mx-2 py-2 mb-1 rounded-lg bg-white/5 border border-white/10">
                  <Link
                    href={myPage}
                    onClick={() => leaveMenu(myPage)}
                    className="flex-1 flex items-center gap-3 min-h-11"
                  >
                    <PlayerAvatar
                      name={displayName}
                      avatarUrl={avatarUrl}
                      size={36}
                      className="rounded-full border border-white/20 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-black text-white truncate">{displayName}</span>
                        {iAmAdmin && <Shield size={12} className="text-cyan-400/80 shrink-0" />}
                      </div>
                      <span className="text-sm text-white/65 font-semibold">Me</span>
                    </div>
                  </Link>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false);
                      handleLogout();
                    }}
                    className="inline-flex items-center justify-center w-11 h-11 rounded-md text-red-400 hover:bg-red-500/10 transition-colors shrink-0"
                    aria-label="Log out"
                  >
                    <LogOut size={18} />
                  </button>
                </div>
              )}
              {!loading && !user && (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-11 flex items-center text-base font-bold rounded-md px-2 -mx-2 mb-1 text-[#7DFF62] bg-[#7DFF62]/5 border border-[#7DFF62]/20"
                >
                  Log in / Sign up
                </Link>
              )}

              {/* The LIVE badge in the bar is hidden below `sm` to fit the
                  logo, so phones get the shortcut here instead. */}
              {live && (
                <Link
                  href={live.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="sm:hidden min-h-11 flex items-center gap-2.5 rounded-md px-2 -mx-2 mb-1 bg-red-500/10 border border-red-500/30 text-red-400 text-base font-bold"
                >
                  <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                  </span>
                  {hosting ? "Resume live game" : "Watch live game"}
                </Link>
              )}

              <p className="pt-2 pb-1 text-sm font-black text-white/70">
                More
              </p>
              {[...(iAmAdmin ? [ADMIN_LINK] : []), ...mobileMenuLinks].map((l) => {
                const active = pathname === l.href || pathname.startsWith(l.href + "/");
                const Icon = l.icon;
                const admin = l.href === ADMIN_LINK.href;
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => leaveMenu(l.href)}
                    aria-current={active ? "page" : undefined}
                    className={`min-h-11 flex items-center gap-3 text-base font-bold rounded-md px-2 -mx-2 transition-colors ${
                      active
                        ? "text-[#7DFF62] bg-[#7DFF62]/5"
                        : admin
                          ? "text-cyan-400/90 hover:text-cyan-300 hover:bg-cyan-400/10"
                          : "text-white/70 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <Icon size={18} aria-hidden="true" className="shrink-0 opacity-80" />
                    {l.label}
                  </Link>
                );
              })}
              {!loading && user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setFeedbackOpen(true);
                  }}
                  className="min-h-11 flex items-center gap-3 text-base font-bold rounded-md px-2 -mx-2 text-left text-white/70 hover:text-white hover:bg-white/5 transition-colors"
                >
                  <MessageSquarePlus size={18} aria-hidden="true" className="shrink-0 opacity-80" />
                  Send feedback
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {feedbackOpen && <FeedbackSheet onClose={() => setFeedbackOpen(false)} />}
      <FestiveLights />
    </nav>
    <GroupNotices userId={user?.id ?? null} />
    </>
  );
}

/**
 * Inline SVG poker chip used as the brand mark. Animates: spins one full
 * turn on hover and "breathes" a soft glow continuously so it feels alive
 * without being distracting.
 */
function PokerChip() {
  return (
    <motion.div
      whileHover={{ rotate: 360 }}
      transition={{ duration: 0.7, ease: "easeInOut" }}
      className="relative w-8 h-8 md:w-9 md:h-9 shrink-0"
      aria-hidden="true"
    >
      {/* Soft glow halo behind the chip — subtle pulse so it draws the eye */}
      <span className="chip-halo absolute inset-0 rounded-full bg-[#7DFF62]/40 blur-md" />
      <svg viewBox="0 0 40 40" className="relative w-full h-full">
        <defs>
          <linearGradient id="chipRim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7DFF62" />
            <stop offset="100%" stopColor="#E8C98F" />
          </linearGradient>
          <linearGradient id="chipFace" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1a1f29" />
            <stop offset="100%" stopColor="#070909" />
          </linearGradient>
        </defs>
        {/* Outer rim */}
        <circle cx="20" cy="20" r="18" fill="url(#chipFace)" stroke="url(#chipRim)" strokeWidth="2" />
        {/* Edge dashes — what makes a poker chip a poker chip */}
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <rect
            key={deg}
            x="19"
            y="2"
            width="2"
            height="4.5"
            rx="0.5"
            fill="#7DFF62"
            transform={`rotate(${deg} 20 20)`}
          />
        ))}
        {/* Inner ring */}
        <circle cx="20" cy="20" r="11" fill="none" stroke="url(#chipRim)" strokeWidth="1" opacity="0.55" />
        {/* Spade pip in the centre */}
        <path
          d="M20 12 C 16 16, 14 18, 14 21 C 14 23, 16 24, 18 23 C 17.5 25, 17 26, 16 27 H 24 C 23 26, 22.5 25, 22 23 C 24 24, 26 23, 26 21 C 26 18, 24 16, 20 12 Z"
          fill="#7DFF62"
        />
      </svg>
    </motion.div>
  );
}
