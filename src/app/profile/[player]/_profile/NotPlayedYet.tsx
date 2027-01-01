import Link from "@/lib/groups/nav";
import { GO } from "@/components/vault/kit";

/** In place of a wall of zeros for someone who's on the list but hasn't sat down for money yet. */
export default function NotPlayedYet({ name, played }: { name: string; /** They have played for points. */ played: boolean }) {
  return (
    <section className="flex flex-col items-center px-5 pt-4 text-center">
      <h2 className="text-[22px] font-bold leading-tight text-balance">{played ? `${name} hasn\u2019t played for money yet` : `There\u2019s a seat waiting for ${name}`}</h2>
      <p className="mt-2 max-w-sm text-[17px] leading-snug text-[#C9C4B8] text-pretty">Results, trophies and rivals start with the first night.</p>
      <Link href="/games/poll" className={`mt-5 ${GO}`}>
        See the next nights
      </Link>
    </section>
  );
}
