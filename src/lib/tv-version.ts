// Different for every release (next.config.ts sets it as the site is built). A TV
// can sit on the same page for weeks, so it compares this with the one it
// started with, and reloads itself when there's something newer.

export const TV_VERSION = process.env.APP_BUILD ?? "here";
