import Link from "@/lib/groups/nav";
import { Vote } from "@/components/icons";
import Picture from "@/components/Picture";

/** In place of a wall of zeros for someone who's on the list but hasn't sat down for money yet. */
export default function NotPlayedYet({ name, played }: { name: string; /** They have played for points. */ played: boolean }) {
  return (
    <section className="rise-in mb-4 flex flex-col items-center rounded-2xl border border-[#7DFF62]/25 bg-[radial-gradient(90%_80%_at_50%_0%,rgba(57,255,20,0.12),rgba(255,255,255,0.04)_70%)] px-5 pb-6 pt-5 text-center">
      <span className="relative block h-32 w-36">
        <Picture name="chair" className="absolute inset-0 h-full w-full object-contain" />
      </span>
      <h2 className="mt-3 text-xl font-black tracking-tight text-balance">{played ? `${name} hasn\u2019t played for money yet` : `There\u2019s a seat waiting for ${name}`}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-white/70 text-pretty md:text-base">
        Results, badges and rivals start with the first night.
      </p>
      <Link
        href="/games/poll"
        className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#7DFF62]/40 bg-[#7DFF62]/10 px-4 text-sm font-bold text-[#7DFF62] transition-all hover:bg-[#7DFF62]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]"
      >
        <Vote size={16} aria-hidden="true" /> See the next nights
      </Link>
    </section>
  );
}
