import type { Metadata } from "next";
import InviteFlow from "@/components/invite/InviteFlow";
import InviteMessage from "@/components/invite/InviteMessage";
import { deadInvite } from "@/lib/invite-words";
import { lookAtInvite } from "@/lib/invite-page-data";
import { GROUP_ONE } from "@/lib/groups/service";
import { pageIn } from "@/lib/groups/page";
import { drawForGroup } from "@/lib/groups/settings-db";
import { getSharedData } from "@/lib/shared-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildWelcomeStory, houseFacts } from "@/lib/welcome-story";

// A player's personal invite. Opening it changes nothing, because WhatsApp
// opens links by itself to draw the preview: only turning the card over uses it.
// Nothing here may include who's voted, which is only for people logged in.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const invite = await lookAtInvite(code).catch(() => null);
  const ready = invite?.state === "ready" ? invite : null;
  const title = ready ? `${ready.name}, you've been dealt in` : "Your invite";
  const description = ready ? ready.teaser : "Live games, results and who's in for the next night.";
  return {
    title: { absolute: `${title} | Poker Tracker` },
    description,
    openGraph: { title, description, type: "website", siteName: "Poker Tracker" },
    robots: { index: false, follow: false },
    // The address is the key, so it's never passed on to another site.
    referrer: "same-origin",
  };
}

/** The name on whichever account this phone is logged in to. */
async function whoIsHere(groupId: string): Promise<string | null> {
  const sb = await createSupabaseServerClient(groupId);
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  const { data: row } = await sb.from("user_directory").select("player_name").eq("user_id", data.user.id).maybeSingle();
  return (row as { player_name: string } | null)?.player_name ?? "there";
}

export default async function InvitePage({ params }: Props) {
  const { code } = await params;
  const invite = await lookAtInvite(code);
  const groupId = invite?.groupId ?? GROUP_ONE;
  const [me, { statGames, avatarMap }] = await Promise.all([whoIsHere(groupId), getSharedData(groupId), drawForGroup(groupId)]);
  const theirs = !!me && invite?.name.toLowerCase() === me.toLowerCase();

  if (me && !(theirs && invite?.state === "used")) {
    const text =
      invite?.state !== "ready" ? "This phone's already logged in, so you don't need a link."
      : theirs ? "You don't need this on this phone. It'll still work once on another one."
      : `This one's for ${invite.name}. It hasn't been used, so it'll still work for them.`;
    return <InviteMessage title={me === "there" ? "You're already in" : `You're already in, ${me}`} text={text} />;
  }
  if (!invite || (invite.state !== "ready" && !theirs)) {
    return <InviteMessage {...deadInvite(invite && invite.state !== "ready" ? invite.state : null)} logIn />;
  }

  const story = buildWelcomeStory(statGames, invite.name);
  const photos: Record<string, string> = {};
  const shown = [invite.name, story?.rival?.opponent].map((n) => n?.toLowerCase());
  for (const [name, url] of Object.entries(avatarMap)) {
    if (shown.includes(name.toLowerCase())) photos[name.toLowerCase()] = url;
  }
  return (
    <InviteFlow
      code={code}
      name={invite.name}
      teaser={invite.teaser}
      photos={photos}
      story={story}
      house={houseFacts(statGames)}
      alreadyIn={theirs}
      home={theirs ? await pageIn(groupId, "/") : "/"}
      // The nights to vote on at the end go by the address, and this one is Toby's.
      welcome={groupId === GROUP_ONE}
    />
  );
}
