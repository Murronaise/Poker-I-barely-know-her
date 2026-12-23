// Draws the festive artwork in public/festive (see src/components/festive), and the Christmas
// card backs for the table in public/looks. Run it again after
// changing a colour or a shape:  node scripts/draw-festive.mjs
import fs from "node:fs";
import path from "node:path";
const SUIT = {
  spade: "M12 1.800C9.200 6.300 3 9.400 3 14.200c0 2.700 2 4.500 4.300 4.500 1.500 0 2.800-.7 3.600-1.800-.2 2-1 3.700-2.500 5.100h7.200c-1.500-1.400-2.300-3.100-2.500-5.100.8 1.100 2.100 1.800 3.600 1.800 2.300 0 4.300-1.800 4.300-4.500C21 9.400 14.800 6.300 12 1.800z",
  heart: "M12 21.400C5.200 15.700 2.200 12.400 2.200 8.500 2.200 5.300 4.600 3 7.400 3c1.900 0 3.600 1 4.600 2.800C13 4 14.700 3 16.600 3c2.800 0 5.200 2.300 5.200 5.500 0 3.900-3 7.200-9.800 12.900z",
  club: "M12 1.900a4.700 4.700 0 0 0-3.900 7.300 4.700 4.700 0 1 0 2.800 7.400c-.2 2-1 3.900-2.500 5.400h7.200c-1.500-1.500-2.300-3.400-2.500-5.400a4.700 4.700 0 1 0 2.800-7.400A4.700 4.700 0 0 0 12 1.900z",
  diamond: "M12 1.400c2.300 4 5 7.400 8.600 10.600-3.600 3.200-6.300 6.600-8.600 10.600C9.700 18.600 7 15.200 3.400 12 7 8.800 9.700 5.400 12 1.400z",
};
const COL = { spade: "#22D3EE", heart: "#FF4D63", club: "#39FF14", diamond: "#FFC53D" };
const ORDER = ["spade", "heart", "club", "diamond"];
const wrap = (vb, body, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" ${extra}>${body}</svg>`;

// ---- fairy lights: 4 swags, 12 bulbs, suits in turn, three groups that twinkle apart
const SW = 104, bulbs = [];
for (let s = 0; s < 4; s++) for (const t of [1 / 6, 1 / 2, 5 / 6]) bulbs.push({ x: (s + t) * SW, y: 6 + 32 * t * (1 - t), suit: ORDER[bulbs.length % 4], g: bulbs.length % 3, r: [9, 0, -9][bulbs.length % 3] });
const wire = `<path d="M0 6${[0, 1, 2, 3].map((s) => `Q${s * SW + 52} 22 ${(s + 1) * SW} 6`).join("")}" fill="none" stroke="#0b1512" stroke-width="3"/><path d="M0 6${[0, 1, 2, 3].map((s) => `Q${s * SW + 52} 22 ${(s + 1) * SW} 6`).join("")}" fill="none" stroke="#4f7463" stroke-width="1.300"/>`;
const at = (b, inner) => `<g transform="translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${b.r})">${inner}</g>`;
const base = wrap("0 0 416 44", wire + bulbs.map((b) => at(b, `<path d="${SUIT[b.suit]}" transform="translate(-6.500 2) scale(.54)" fill="${COL[b.suit]}" fill-opacity=".22" stroke="${COL[b.suit]}" stroke-opacity=".55" stroke-width="1.200"/><rect x="-2" y="-1" width="4" height="4" rx="1" fill="#8fa79b"/>`)).join(""), 'width="416" height="44"');
const lit = (g) => wrap("0 0 416 44", `<defs>${ORDER.map((k) => `<radialGradient id="h${k}"><stop offset="0" stop-color="${COL[k]}" stop-opacity=".6"/><stop offset=".45" stop-color="${COL[k]}" stop-opacity=".2"/><stop offset="1" stop-color="${COL[k]}" stop-opacity="0"/></radialGradient>`).join("")}</defs>` + bulbs.filter((b) => b.g === g).map((b) => at(b, `<circle cy="9" r="17" fill="url(#h${b.suit})"/><path d="${SUIT[b.suit]}" transform="translate(-6.500 2) scale(.54)" fill="${COL[b.suit]}"/><ellipse cx="-1.600" cy="7.500" rx="1.500" ry="2.300" fill="#fff" fill-opacity=".75"/><rect x="-2" y="-1" width="4" height="4" rx="1" fill="#8fa79b"/>`)).join(""), 'width="416" height="44"');

// ---- snowflake whose six arms end in a suit
const flake = (k, c = "#EAF6FF") => wrap("-66 -66 132 132", [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a})"><path d="M0-8V-38M0-19l-10-9M0-19l10-9" stroke="${c}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="${SUIT[k]}" transform="translate(-13.800 -64) scale(1.150)" fill="${c}"/></g>`).join("") + `<path d="M0-10l8.700 5v10L0 10l-8.700-5V-5z" fill="none" stroke="${c}" stroke-width="3.600"/>`);

// ---- Santa hat, bow, jumper
const hat = wrap("0 0 64 52", `<defs><linearGradient id="fxh" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F0475A"/><stop offset=".55" stop-color="#C81E33"/><stop offset="1" stop-color="#8E1021"/></linearGradient><linearGradient id="fxf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#C6D7E8"/></linearGradient></defs><path d="M8 41C9.500 24 18 7.500 33 6.300 45.500 5.400 55.500 13 58.500 26c-4.500-3.800-9.200-4.600-12.700-3.200 3.300 5.200 5.200 11 5.600 18.200z" fill="url(#fxh)"/><path d="M45.800 22.800c-3.700-4.600-8.400-7-13.300-7" fill="none" stroke="#7D0C1B" stroke-width="1.600" stroke-linecap="round" stroke-opacity=".7"/><circle cx="58" cy="27.500" r="5.400" fill="url(#fxf)"/><path d="M8.500 37.800c1.700-2.600 5-2.800 7-1.200 2-2.200 5.300-2.200 7.200-.2 2-2.200 5.400-2.200 7.300 0 2-2.200 5.300-2.200 7.200 0 2-2 5.300-2 7.200.2 2.300-1.600 5.500-1.300 7 1.200 3.200 1.900 3.300 7.200.2 9.200-1.500 2.700-5.100 3-7.200 1.200-2 2.100-5.300 2.100-7.200 0-2 2.200-5.300 2.200-7.300 0-1.900 2.200-5.200 2.200-7.200 0-2 2.100-5.200 2.100-7.200 0-2.100 1.700-5.500 1.400-7-1.200-3.200-2-3.200-7.300 0-9.200z" fill="#000" fill-opacity=".38" transform="translate(0 2.500)"/><path d="M8.500 37.800c1.700-2.600 5-2.800 7-1.200 2-2.200 5.300-2.200 7.200-.2 2-2.200 5.400-2.200 7.300 0 2-2.200 5.300-2.200 7.200 0 2-2 5.300-2 7.200.2 2.300-1.600 5.500-1.300 7 1.200 3.200 1.900 3.300 7.200.2 9.200-1.500 2.700-5.100 3-7.200 1.200-2 2.100-5.300 2.100-7.200 0-2 2.200-5.300 2.200-7.300 0-1.900 2.200-5.200 2.200-7.200 0-2 2.100-5.200 2.100-7.200 0-2.100 1.700-5.500 1.400-7-1.200-3.200-2-3.200-7.300 0-9.200z" fill="url(#fxf)"/>`);
const bow = wrap("0 0 48 30", `<path d="M22 14l-8 15 6.500-2 3.500 3 1-14zM26 14l8 15-6.500-2-3.500 3-1-14z" fill="#A31628"/><path d="M24 13C17 1 3 .5 3 8.500S16 19 24 13z" fill="#E03347"/><path d="M24 13C31 1 45 .5 45 8.500S32 19 24 13z" fill="#E03347"/><path d="M22 12.500C16 6 8.500 5 7.500 8.500S16 14.500 22 12.500zM26 12.500C32 6 39.500 5 40.500 8.500S32 14.500 26 12.500z" fill="#8E1021"/><rect x="19.500" y="8" width="9" height="9.500" rx="3" fill="#F0475A"/>`);
const SPADE = ["....#....", "...###...", "..#####..", ".#######.", "#########", "#########", ".##.#.##.", "....#....", "...###..."];
const knit = (cols, rows, colour, c = 4, bg = "#5E0D1A") => { const by = {}; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const k = colour(x, y); (by[k] ??= []).push(`M${x * c} ${y * c}l${c / 2} ${c * .45} ${c / 2}-${c * .45}v${c * .66}l-${c / 2} ${c * .45}-${c / 2}-${c * .45}z`); } return wrap(`0 0 ${cols * c} ${rows * c}`, `<rect width="100%" height="100%" fill="${bg}"/>` + Object.entries(by).map(([k, d]) => `<path fill="${k}" d="${d.join("")}"/>`).join(""), `width="${cols * c}" height="${rows * c}"`); };
const RED = "#B31B30", CREAM = "#F3EFE6", PINE = "#1F8A4C";
const back = knit(15, 21, (x, y) => { const z = [0, 1, 2, 1][x % 4]; if (y === 1 + z || y === 19 - z) return CREAM; if ((y === 5 || y === 15) && x % 2) return PINE; const p = SPADE[y - 6]?.[x - 3]; return p === "#" ? CREAM : RED; }, 4);
// Framed like the other card backs in public/looks.
const card = wrap("0 0 100 140", `<clipPath id="in"><rect x="5" y="5" width="90" height="130" rx="5"/></clipPath><rect width="100" height="140" rx="9" fill="${CREAM}"/><g clip-path="url(#in)">${back.replace(/^<svg[^>]*>/, '<svg x="5" y="5" width="90" height="130" viewBox="0 0 60 84" preserveAspectRatio="none">')}</g>`, `preserveAspectRatio="none"`);
const gold = hat.replaceAll("fxh", "fxg").replace("#F0475A", "#FFE79A").replace("#C81E33", "#F2B62E").replace("#8E1021", "#A06F0A").replace("#7D0C1B", "#8A5E06");

// ---- settled snow: stretched to fit, so wide screens get their own longer drawing
const cap = (w, seed, { up = 7, down = 6, step = 22, edge = 8 } = {}) => {
  let q = seed * 7919; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, B = 12, P = [[edge - 4, B + 3.5]];
  for (let x = edge + 3; x < w - edge - 3; x += step * (0.7 + r() * 0.7)) P.push([x, B - 2.5 - r() * (up - 2.5)]);
  P.push([w - edge + 4, B + 3.5]);
  for (let x = w - edge - 7; x > edge + 7; x -= step * (0.5 + r() * 0.6)) P.push([x, B + 1 + r() * down]);
  const n = P.length, f = (v) => v.toFixed(1); let d = `M${f(P[0][0])} ${f(P[0][1])}`;
  for (let i = 0; i < n; i++) { const [a, b, c, e] = [-1, 0, 1, 2].map((k) => P[(i + k + n) % n]); d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`; }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(w)} 26" preserveAspectRatio="none"><defs><linearGradient id="fxc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FDFEFF"/><stop offset=".55" stop-color="#DCE9F6"/><stop offset="1" stop-color="#A9C1DA"/></linearGradient></defs><path d="${d}Z" fill="#03080e" fill-opacity=".45" transform="translate(0 2)"/><path d="${d}Z" fill="url(#fxc)"/></svg>`;
};

const files = {
  "lights": base, "lights-a": lit(0), "lights-b": lit(1), "lights-c": lit(2),
  ...Object.fromEntries(ORDER.map((k) => [`flake-${k}`, flake(k)])),
  "hat": hat, "hat-gold": gold, "bow": bow, "../looks/back-christmas": card,
  "snow-card": cap(380, 3), "snow-card-wide": cap(1000, 9), "snow-step": cap(112, 5, { up: 6, down: 5, step: 18, edge: 5 }), "snow-bar": cap(412, 5, { up: 9, down: 2, step: 34, edge: -14 }),
};
const dir = path.join(import.meta.dirname, "..", "public", "festive");
fs.mkdirSync(dir, { recursive: true });
for (const [name, svg] of Object.entries(files)) fs.writeFileSync(path.join(dir, `${name}.svg`), svg.replace(/(\.\d*?[1-9])0+(?=\D)|\.0+(?=\D)/g, "$1") + "\n");
console.log(Object.keys(files).length, "files,", (Object.values(files).join("").length / 1024).toFixed(0), "KB");
