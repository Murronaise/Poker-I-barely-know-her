// The page a TV opens at /tv (src/app/tv/route.ts). Plain HTML and old-style
// script on purpose: many TVs have a browser from years ago, which shows a blank
// page for anything newer. So no React, no Tailwind and none of the site's
// layout. What it does is in public/tv-art, and tv-art.test.ts keeps it old.

const SCRIPTS = ["draw", "changes", "moments", "tv"];

/** `version` changes with every release, so a TV never mixes old files with new. */
export function tvPage(version: string): string {
  const v = encodeURIComponent(version);
  return `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<meta name="color-scheme" content="dark">
<title>Poker Tracker TV</title>
<link rel="icon" href="/icons/icon-192.png">
<style>
html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#000;cursor:none}
#sorry{display:none;margin:0;padding:20% 10% 0;font:600 40px/1.4 Arial,sans-serif;color:#fffaeb;text-align:center}
</style>
</head>
<body data-v="${v}">
<p id="sorry">This TV&rsquo;s browser is too old to show the table. Try a laptop with an HDMI cable instead.</p>
<noscript><p style="padding:20% 10% 0;font:600 40px/1.4 Arial,sans-serif;color:#fffaeb;text-align:center">This page needs JavaScript switched on.</p></noscript>
<script>setTimeout(function(){if(!window.PokerTVOn)document.getElementById("sorry").style.display="block"},15000)</script>
${SCRIPTS.map((name) => `<script src="/tv-art/${name}.js?v=${v}"></script>`).join("\n")}
</body>
</html>
`;
}
