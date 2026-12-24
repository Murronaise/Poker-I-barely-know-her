import type { Metadata } from "next";
import { changelog } from "@/lib/changelog";
import { recentEntries } from "@/lib/changelog-view";
import WhatsNew from "./WhatsNew";

export const metadata: Metadata = { title: "What's New" };

/** Days sent with the page. The rest is over 200KB, so it's fetched when someone asks for it. */
const DAYS = 6;

export default function ChangelogPage() {
  const recent = recentEntries(changelog, DAYS);
  return <WhatsNew recent={recent} hasMore={recent.length < changelog.length} />;
}
