// The back of an invite card and the chip in the middle of it, as pictures.
// Kept as text so the page and WhatsApp's preview picture share one drawing.

const picture = (width: number, height: number, box: string, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${body}</svg>`,
  )}`;

const chip =
  '<circle cx="20" cy="20" r="18" fill="#0b1510" stroke="#39ff14" stroke-width="2"/>' +
  '<circle cx="20" cy="20" r="14.5" fill="none" stroke="#39ff14" stroke-width="3" stroke-dasharray="3 8.4"/>' +
  '<path d="M20 12C16 16 14 18 14 21c0 2 2 3 4 2-.5 2-1 3-2 4h8c-1-1-1.5-2-2-4 2 1 4 0 4-2 0-3-2-5-6-9z" fill="#39ff14"/>';

const stripes = (id: string, turn: number, opacity: number) =>
  `<pattern id="${id}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(${turn})">` +
  `<rect width="4" height="9" fill="#39ff14" opacity="${opacity}"/></pattern>`;

export const CHIP_LOGO = picture(80, 80, "0 0 40 40", chip);

export const CARD_BACK = picture(
  424,
  594,
  "0 0 212 297",
  '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#164a2b"/><stop offset="1" stop-color="#0a1d13"/></linearGradient>' +
    stripes("a", 45, 0.14) + stripes("b", -45, 0.08) + "</defs>" +
    ["g", "a", "b"].map((id) => `<rect x="1" y="1" width="210" height="295" rx="18" fill="url(#${id})"/>`).join("") +
    '<rect x="4.5" y="4.5" width="203" height="288" rx="15" fill="none" stroke="#0a1510" stroke-width="5"/>' +
    '<rect x="1" y="1" width="210" height="295" rx="18" fill="none" stroke="#39ff14" stroke-opacity=".75" stroke-width="2"/>' +
    '<rect x="11.75" y="11.75" width="188.5" height="273.5" rx="12" fill="none" stroke="#39ff14" stroke-opacity=".35" stroke-width="1.5"/>' +
    '<circle cx="106" cy="148.5" r="48.5" fill="#0a1510" stroke="#39ff14" stroke-opacity=".5" stroke-width="1.5"/>' +
    `<g transform="translate(68 110.5) scale(1.9)">${chip}</g>`,
);
