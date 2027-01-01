import { Check } from "@/components/icons";
import type { MyGroup } from "@/lib/groups/joining-db";
import Link from "@/lib/groups/nav";
import { inGroup } from "@/lib/groups/address";
import GroupCard, { SMALL } from "./GroupCard";

/** Your groups, each one a tap to go to, and the ways to be in another. */
export default function GroupCards({ groups, here }: { groups: MyGroup[]; here?: MyGroup }) {
  return (
    <>
      <ul className="mt-3.5 grid gap-3">
        {groups.map((g) => (
          <li key={g.code ?? "first"}>
            {/* A whole new page: names and money must never carry over. */}
            <a href={inGroup(g.code, "/")} aria-current={g === here ? "true" : undefined} className="block rounded-[22px] transition-transform hover:-translate-y-0.5 motion-reduce:transform-none">
              <GroupCard look={g} name={g.name} size={50}>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>You&apos;re {g.me} here{g.role === "host" ? " · Host" : g.role === "cohost" ? " · Co-host" : ""}</span>
                  {g.askedToHost ? <Waiting>They want you to host</Waiting> : g.voteWaiting && <Waiting>Vote waiting</Waiting>}
                </span>
                {g === here && <span className="absolute right-4 top-1/2 -mt-[15px] grid size-[30px] place-items-center rounded-full bg-[#7DFF62] text-[#04140a]"><Check size={18} strokeWidth={3.5} aria-label="You're here" /></span>}
              </GroupCard>
            </a>
          </li>
        ))}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Link href="/start" className={`${SMALL} min-h-[50px]`}>+ Start one</Link>
        <Link href="/join" className={`${SMALL} min-h-[50px]`}>Join one</Link>
      </div>
    </>
  );
}

const Waiting = ({ children }: { children: string }) => <span className="rounded-full bg-[#E8C98F] px-2.5 py-0.5 text-sm font-extrabold text-[#1a1400]">{children}</span>;
