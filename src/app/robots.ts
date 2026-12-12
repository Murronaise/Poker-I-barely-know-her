import type { MetadataRoute } from "next";

// Keep the whole site out of search engines. The only crawlers allowed in are
// the link-preview fetchers used when someone pastes a game or poll link into
// WhatsApp, Telegram, Slack, Discord, iMessage and so on: they need the page
// and its share image to build the preview card, and they don't index the
// site in a search engine. (WhatsApp ignores robots.txt anyway; the rest are
// listed so previews keep working.) Pages also carry a noindex tag/header, so
// search engines that find a link elsewhere still won't list them.
const LINK_PREVIEW_BOTS = [
  "WhatsApp",
  "facebookexternalhit",
  "Facebot",
  "Twitterbot",
  "TelegramBot",
  "Slackbot",
  "Slack-ImgProxy",
  "Discordbot",
  "LinkedInBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: LINK_PREVIEW_BOTS, allow: "/" },
      { userAgent: "*", disallow: "/" },
    ],
  };
}
