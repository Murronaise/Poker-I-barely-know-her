"use client";

// /groups: the ones you're in, or for a new login with nowhere to go, two clear choices.

import { useRouter } from "@/lib/groups/nav";
import type { MyGroup } from "@/lib/groups/joining-db";
import Link from "@/lib/groups/nav";
import { doorPicture } from "@/lib/groups/look";
import GroupCard, { TITLE } from "./GroupCard";
import GroupCards from "./GroupCards";
import Stage, { WidePicture } from "./Stage";

export default function GroupList({ groups }: { groups: MyGroup[] }) {
  const router = useRouter();
  if (groups.length > 0) {
    return (
      <Stage at="list" back={() => router.back()}>
        <h1 className={`${TITLE} mt-4`}>Your groups</h1>
        <div className="pb-8"><GroupCards groups={groups} /></div>
      </Stage>
    );
  }
  return (
    <Stage at="none" wide={<WidePicture src={doorPicture("green")} width={740} height={685} fade />}>
      <h1 className={`${TITLE} mt-1 text-center`}>Where are you playing?</h1>
      <div className="mt-5 grid gap-3 pb-8">
        <Link href="/join" className="block rounded-[22px]"><GroupCard look={{ colour: "green", emblem: "spade" }} name="Join a group" size={50}><p>I&apos;ve been sent a link or a code</p></GroupCard></Link>
        <Link href="/start" className="block rounded-[22px]"><GroupCard look={{ colour: "purple", emblem: "crown" }} name="Start a group" size={50}><p>I sort out the nights</p></GroupCard></Link>
      </div>
    </Stage>
  );
}
