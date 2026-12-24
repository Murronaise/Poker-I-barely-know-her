import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { cache } from "react";
import GroupCard, { GO, LEAD, TITLE } from "@/components/groups/GroupCard";
import JoinGroup from "@/components/groups/JoinGroup";
import Stage, { WidePicture } from "@/components/groups/Stage";
import Link from "@/lib/groups/nav";
import { inGroup } from "@/lib/groups/address";
import { tidyCode } from "@/lib/groups/joining";
import { atTheDoor, placeIn, waitingOn, whoIsAsking } from "@/lib/groups/joining-db";
import { doorPicture } from "@/lib/groups/look";

// Opening it changes nothing: WhatsApp opens links by itself to draw the preview.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ in?: string }> };
const doorFor = cache(async (typed: string) => {
  const code = tidyCode(typed);
  const door = code && (await atTheDoor(code));
  return door ? { code, door } : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await doorFor((await params).code).catch(() => null);
  const title = found ? `${found.door.host} has saved you a seat` : "Join a group";
  const description = found ? `Come and play at ${found.door.name}. Tap to find your name.` : "Live games, results and who's in for the next night.";
  return {
    title: { absolute: `${title} | Poker Tracker` },
    description,
    openGraph: { title, description, type: "website", siteName: "Poker Tracker" },
    robots: { index: false, follow: false },
    // The address is the key, so it's never passed on to another site.
    referrer: "same-origin",
  };
}

export default async function JoinPage({ params, searchParams }: Props) {
  const [found, me] = await Promise.all([doorFor((await params).code), whoIsAsking()]);
  if (!found) {
    return (
      <Stage at="none" wide={<WidePicture src={doorPicture("grey")} width={740} height={685} fade />} foot={<Link href="/join" className={GO}>Type a code</Link>}>
        <GroupCard look={{ colour: "grey", emblem: "spade" }} name="Nobody's in" className="-mt-14"><p>This link doesn&apos;t open a group</p></GroupCard>
        <h1 className={`${TITLE} mt-6 text-center`}>That link&apos;s stopped working</h1>
        <p className={`${LEAD} mt-1.5 text-center`}>The host may have made a new one. Ask them to send it again.</p>
      </Stage>
    );
  }
  const { code, door: { id, ...door } } = found;
  const [place, waiting] = me ? await Promise.all([placeIn(me.userId, id), waitingOn(me.userId, id)]) : [null, null];
  if (place) redirect(inGroup(place.code, "/"));
  return <JoinGroup code={code} door={door} signedIn={!!me} waiting={waiting} straightIn={(await searchParams).in === "1"} />;
}
