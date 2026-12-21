import type { Metadata } from "next";
import { cache } from "react";
import { loadAutoConfirmSettings } from "@/lib/auto-confirm-settings";
import PollsCalendarClient from "./PollsCalendarClient";

// Server wrapper around the (client) poll calendar so the page can set
// link-preview metadata. It lives here rather than in layout.tsx because only
// a page receives `searchParams`, and the preview image URL carries the same
// `?v=` cache-buster as the shared link (WhatsApp caches previews per URL).
//
// /games/poll/new and /games/poll/[id] (the old per-weekend poll
// create/vote pages) were removed (G1, 14 Dec 2026) — only this Yearly
// Calendar remains.

// The link preview and the page both need the quorum: one read per request.
const loadSettings = cache(() => loadAutoConfirmSettings());

const TITLE = "Vote for the next poker night 🃏";
const describe = (quorum: number) => `Tap the dates you can make — ${quorum}+ votes and it's game on.`;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const DESCRIPTION = describe((await loadSettings()).quorum);
  const raw = Array.isArray(sp.v) ? sp.v[0] : sp.v;
  const v = raw && /^[A-Za-z0-9_-]{1,24}$/.test(raw) ? raw : undefined;
  const query = v ? `?v=${v}` : "";
  const image = `/api/share/poll${query}`; // made absolute by metadataBase in the root layout
  const images = [{ url: image, width: 1200, height: 630, alt: "Upcoming poker night dates and votes" }];
  return {
    title: "Polls",
    description: DESCRIPTION,
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      type: "website",
      siteName: "Poker Tracker",
      url: `/games/poll${query}`,
      images,
    },
    twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [image] },
  };
}

export default async function PollsPage() {
  const { quorum } = await loadSettings();
  return <PollsCalendarClient quorum={quorum} />;
}
