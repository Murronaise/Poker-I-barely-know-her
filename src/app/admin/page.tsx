import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  BarChart3,
  CalendarCheck,
  ChevronRight,
  Download,
  Eye,
  FlaskConical,
  GitMerge,
  MessageSquareText,
  Plus,
  Send,
  Shield,
  Undo2,
  UserCog,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import BackLink from "@/components/BackLink";
import {
  AlertsSection,
  CardSkeleton,
  CronStatusSection,
  GameCard,
  MoneyCard,
  PollCard,
} from "@/components/admin/AdminHomeCards";

export const dynamic = "force-dynamic";

type Tool = {
  href: string;
  title: string;
  blurb: string;
  icon: LucideIcon;
  /** Tailwind text colour for the icon, plus matching tint/border. */
  tone: string;
  /**
   * File download (e.g. a generated zip) rather than a page to navigate
   * to — rendered as a plain anchor with `download` instead of a Next
   * `Link`, since there's no route to prefetch or client-navigate to.
   */
  download?: boolean;
};

// Every admin-only destination in one place. Before this page, Merge and
// Restore had no link anywhere (URL only) and Site Activity was buried on the
// admin's own profile.
const SECTIONS: { title: string; tools: Tool[] }[] = [
  {
    title: "Game night",
    tools: [
      {
        href: "/games/create",
        title: "Start New Game",
        blurb: "Pick players, buy-in and blinds, then open the live table.",
        icon: Plus,
        tone: "text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/25",
      },
      {
        href: "/admin/payouts",
        title: "Pay Winners",
        blurb: "Go through everyone you owe and pay them via PayPal.",
        icon: Banknote,
        tone: "text-blue-300 bg-blue-500/10 border-blue-400/25",
      },
      {
        href: "/admin/invites",
        title: "Invites",
        blurb: "Send a player their own link into the app.",
        icon: Send,
        tone: "text-cyan-400 bg-cyan-400/10 border-cyan-400/25",
      },
      {
        href: "/players/new",
        title: "Add Player",
        blurb: "Put a new face on the roster.",
        icon: UserPlus,
        tone: "text-yellow-400 bg-yellow-400/10 border-yellow-400/25",
      },
      {
        href: "/admin/test-games",
        title: "Test Games",
        blurb: "Try new features on a practice table. Never touches stats.",
        icon: FlaskConical,
        tone: "text-amber-400 bg-amber-400/10 border-amber-400/25",
      },
    ],
  },
  {
    title: "Tools",
    tools: [
      {
        href: "/admin/visits",
        title: "Site Activity",
        blurb: "Who hasn't opened the app lately.",
        icon: Eye,
        tone: "text-cyan-400 bg-cyan-400/10 border-cyan-400/25",
      },
      {
        href: "/admin/attendance",
        title: "Attendance",
        blurb: "Who hasn't played lately, best night of the week, turnout trend.",
        icon: BarChart3,
        tone: "text-cyan-400 bg-cyan-400/10 border-cyan-400/25",
      },
      {
        href: "/admin/auto-confirm",
        title: "Auto-confirm Rules",
        blurb: "How many yes votes lock a night in, and how far ahead.",
        icon: CalendarCheck,
        tone: "text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/25",
      },
      {
        href: "/admin/feedback",
        title: "Feedback",
        blurb: "What players have sent you, and who from.",
        icon: MessageSquareText,
        tone: "text-cyan-400 bg-cyan-400/10 border-cyan-400/25",
      },
      {
        href: "/admin/roles",
        title: "Co-hosts",
        blurb: "Choose who else can run the game.",
        icon: UserCog,
        tone: "text-cyan-400 bg-cyan-400/10 border-cyan-400/25",
      },
      {
        href: "/admin/merge",
        title: "Merge Names",
        blurb: "Fold duplicate spellings into one player.",
        icon: GitMerge,
        tone: "text-purple-400 bg-purple-400/10 border-purple-400/25",
      },
      {
        href: "/admin/restore",
        title: "Restore Games",
        blurb: "Bring back a game that was deleted.",
        icon: Undo2,
        tone: "text-orange-400 bg-orange-400/10 border-orange-400/25",
      },
      {
        href: "/admin/live-games",
        title: "Leftover Live Games",
        blurb: "Find and discard live tables nobody ended.",
        icon: AlertTriangle,
        tone: "text-red-400 bg-red-500/10 border-red-400/25",
      },
      {
        href: "/api/admin/export",
        title: "Export Everything",
        blurb: "Download games, players, payments, polls, notes, bets, feedback and logs as a zip.",
        icon: Download,
        tone: "text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/25",
        download: true,
      },
    ],
  },
];

export default async function AdminHubPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  const userIsAdmin = await isAdminDb(sb, user?.email);
  if (!userIsAdmin) redirect("/");

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      {/* Faint console grid behind the header, fading out downwards. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-5xl mx-auto">
        <BackLink fallbackHref="/" fallbackLabel="Home" className="mb-6" />

        <header className="mb-8 animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-xs font-bold uppercase tracking-wider text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)] animate-pulse" aria-hidden="true" />
            Restricted · Admin clearance
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/30 shadow-[0_0_18px_rgba(34,211,238,0.2)] shrink-0">
              <Shield className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-3xl md:text-5xl font-black tracking-tight uppercase leading-none">
              Admin <span className="text-cyan-400">Console</span>
            </h1>
          </div>
          <p className="text-white/60 text-base mt-3 max-w-2xl">
            Everything only you can do, in one place. Settling up lives on each game&apos;s page.
          </p>
        </header>

        <h2 className="mb-3 flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.16em] text-cyan-300/70">
          <span>Status</span>
          <span className="h-px flex-1 bg-gradient-to-r from-cyan-400/30 to-transparent" aria-hidden="true" />
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8">
          <Suspense fallback={<CardSkeleton />}>
            <MoneyCard sb={sb} />
          </Suspense>
          <Suspense fallback={<CardSkeleton />}>
            <GameCard sb={sb} />
          </Suspense>
          <Suspense fallback={<CardSkeleton />}>
            <PollCard />
          </Suspense>
        </div>

        <Suspense fallback={<CardSkeleton className="mb-8" />}>
          <AlertsSection sb={sb} />
        </Suspense>

        <Suspense fallback={<CardSkeleton className="mb-8" />}>
          <CronStatusSection />
        </Suspense>

        {SECTIONS.map((section, sectionIndex) => (
          <section key={section.title} className="mb-8">
            <h2 className="mb-3 flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.16em] text-cyan-300/70">
              <span>{section.title}</span>
              <span className="text-white/25">[{section.tools.length}]</span>
              <span className="h-px flex-1 bg-gradient-to-r from-cyan-400/30 to-transparent" aria-hidden="true" />
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {section.tools.map((tool, toolIndex) => {
                const Icon = tool.icon;
                const delay = `${(sectionIndex * 3 + toolIndex) * 50}ms`;
                // Running tile number across sections, shown as a
                // console-style index code (01, 02, ...) on each tile.
                const offset = SECTIONS.slice(0, sectionIndex).reduce((n, sec) => n + sec.tools.length, 0);
                const code = String(offset + toolIndex + 1).padStart(2, "0");
                const className =
                  "group relative overflow-hidden animate-fade-up flex items-start gap-4 rounded-2xl p-4 bg-white/5 backdrop-blur-xl border border-white/10 hover:border-cyan-400/40 hover:bg-white/[0.07] hover:shadow-[0_0_20px_rgba(34,211,238,0.15)] transition-[border-color,background-color,box-shadow] min-h-11";
                const content = (
                  <>
                    {/* Left edge status rail lights up on hover. */}
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-cyan-400/0 group-hover:bg-cyan-400 group-hover:shadow-[0_0_8px_rgba(34,211,238,0.8)] transition-colors"
                    />
                    <span className={`p-2.5 rounded-xl border shrink-0 ${tool.tone}`}>
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block font-mono text-xs font-bold tracking-wider text-white/50 group-hover:text-cyan-300/80 transition-colors">
                        {tool.download ? `${code} · DOWNLOAD` : code}
                      </span>
                      <span className="block text-base font-black tracking-wide uppercase group-hover:text-cyan-300 transition-colors">
                        {tool.title}
                      </span>
                      <span className="block text-sm text-white/60">{tool.blurb}</span>
                    </span>
                    {tool.download ? (
                      <Download
                        size={18}
                        aria-hidden="true"
                        className="self-center text-white/50 group-hover:text-cyan-300 transition-colors shrink-0"
                      />
                    ) : (
                      <ChevronRight
                        size={18}
                        aria-hidden="true"
                        className="self-center text-white/50 group-hover:text-cyan-300 group-hover:translate-x-0.5 transition-[color,transform] shrink-0"
                      />
                    )}
                  </>
                );
                // A download has no page to navigate to — a plain anchor
                // with `download` triggers the browser's save flow for a
                // GET response; the route itself enforces admin-only
                // server-side (see src/app/api/admin/export/route.ts).
                return tool.download ? (
                  <a
                    key={tool.href}
                    href={tool.href}
                    download
                    style={{ animationDelay: delay }}
                    className={className}
                  >
                    {content}
                  </a>
                ) : (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    style={{ animationDelay: delay }}
                    className={className}
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        <p className="mt-2 mb-4 text-center font-mono text-xs uppercase tracking-widest text-white/20">
          Session verified · admin only
        </p>
      </div>
    </main>
  );
}
