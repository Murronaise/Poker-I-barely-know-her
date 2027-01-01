// Where everything sits on the Hand Helper's table. The picture was made in
// Blender, so each card's four corners came from there: a card is drawn flat and
// warped onto them, which is why it lies on the cloth whatever its angle.
//
// All of it is for a screen 390 wide. HandHelperSheet scales it to the phone.

/** x and y of the top left, top right, bottom right and bottom left corners. */
export type Quad = number[];

const TABLE: Quad[] = [
  [31.34, 264.92, 93.08, 264.92, 89, 331.08, 24.77, 331.08],
  [97.73, 264.92, 159.48, 264.92, 158.05, 331.08, 93.83, 331.08],
  [164.13, 264.92, 225.87, 264.92, 227.11, 331.08, 162.89, 331.08],
  [230.52, 264.92, 292.27, 264.92, 296.17, 331.08, 231.95, 331.08],
  [296.92, 264.92, 358.66, 264.92, 365.23, 331.08, 301, 331.08],
];
const OWN: Record<number, Quad[]> = {
  4: [
    [12.9, 362.6, 123.1, 355.43, 133, 502.47, 18.23, 510.56],
    [98.03, 353.01, 207.66, 350.64, 212.47, 497.45, 98.27, 500.13],
    [182.34, 350.64, 291.98, 353.01, 291.73, 500.13, 177.53, 497.45],
    [266.9, 355.43, 377.11, 362.6, 371.77, 510.56, 257, 502.47],
  ],
  2: [
    [72.34, 349.6, 188.86, 345.67, 195.72, 501.7, 74.04, 506.18],
    [201.14, 345.67, 317.65, 349.6, 315.96, 506.18, 194.28, 501.7],
  ],
};
const PACK: Quad = [174.82, 202.79, 215.18, 202.79, 215.7, 243.83, 174.3, 243.83];
/** The brass line round the far edge, which fills with green as your chance goes up. */
const EDGE = [
  -24.68, 226.03, -18.24, 222.81, -11.59, 219.74, -4.74, 216.83, 2.33, 214.08, 9.62, 211.48, 17.13, 209.03, 24.87, 206.74,
  32.85, 204.6, 41.07, 202.62, 49.54, 200.78, 58.29, 199.09, 67.33, 197.55, 76.68, 196.15, 86.37, 194.91, 96.45, 193.81,
  106.96, 192.86, 117.99, 192.06, 129.66, 191.4, 142.17, 190.89, 155.85, 190.53, 171.57, 190.31, 195, 190.23, 218.43, 190.31,
  234.15, 190.53, 247.83, 190.89, 260.34, 191.4, 272.01, 192.06, 283.04, 192.86, 293.55, 193.81, 303.63, 194.91, 313.32,
  196.15, 322.67, 197.55, 331.71, 199.09, 340.46, 200.78, 348.93, 202.62, 357.15, 204.6, 365.13, 206.74, 372.87, 209.03,
  380.38, 211.48, 387.67, 214.08, 394.74, 216.83, 401.59, 219.74, 408.24, 222.81, 414.68, 226.03,
];

/** A card before it's laid down. */
export const CARD_W = 300;
export const CARD_H = 420;

export type Shape = {
  /** The whole table's size against the picture: smaller on a short screen. */
  k: number;
  x: (x: number) => number;
  y: (y: number) => number;
  table: Quad[];
  own: Quad[];
  pack: Quad;
  edge: string;
};

/** The layout for a screen this tall, with two or four cards of your own. */
export function shapeFor(height: number, ownCards: number): Shape {
  const k = Math.min(1.04, Math.max(0.78, 1 - (845 - height) / (height < 845 ? 820 : 750)));
  const x = (v: number) => 195 + (v - 195) * k;
  const y = (v: number) => (v + 20) * k + (1 - k) * 34;
  const place = (q: Quad) => q.map((v, i) => (i % 2 ? y(v) : x(v)));
  const edge: string[] = [];
  for (let i = 0; i < EDGE.length; i += 2) {
    const at = x(EDGE[i]);
    if (at > 5 && at < 385) edge.push(`${at.toFixed(1)} ${y(EDGE[i + 1]).toFixed(1)}`);
  }
  return { k, x, y, table: TABLE.map(place), own: OWN[ownCards].map(place), pack: place(PACK), edge: `M${edge.join("L")}` };
}

/** The transform that lays a flat w by h box onto four corners. */
export function warp(q: Quad, w: number, h: number): string {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const a = x1 - x2, b = x3 - x2, c = x0 - x1 + x2 - x3;
  const d = y1 - y2, e = y3 - y2, f = y0 - y1 + y2 - y3;
  const k = a * e - b * d, g = (c * e - b * f) / k, i = (a * f - c * d) / k;
  const m = [
    (x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w,
    (x3 - x0 + i * x3) / h, (y3 - y0 + i * y3) / h, 0, i / h,
    0, 0, 1, 0,
    x0, y0, 0, 1,
  ];
  return `matrix3d(${m.map((v) => +v.toFixed(8)).join()})`;
}

export const middleOf = (q: Quad) => [(q[0] + q[2] + q[4] + q[6]) / 4, (q[1] + q[3] + q[5] + q[7]) / 4];

/** The same four corners, pulled in towards the middle. */
export const inset = (q: Quad, by: number): Quad => {
  const [x, y] = middleOf(q);
  return q.map((v, i) => (i % 2 ? y + (v - y) * by : x + (v - x) * by));
};

/** The box round four corners. */
export function boxOf(q: Quad) {
  const xs = [q[0], q[2], q[4], q[6]], ys = [q[1], q[3], q[5], q[7]];
  const left = Math.min(...xs), top = Math.min(...ys);
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
}

/** Four corners as a drawn line with its corners rounded off. */
export function outline(q: Quad, r = 0.09): string {
  const corner = (j: number) => [q[((j + 4) % 4) * 2], q[((j + 4) % 4) * 2 + 1]];
  let d = "";
  for (let i = 0; i < 4; i++) {
    const [a, b] = corner(i);
    const towards = (j: number, f: number) => {
      const [x, y] = corner(j);
      return `${(a + (x - a) * f).toFixed(1)} ${(b + (y - b) * f).toFixed(1)}`;
    };
    const long = r * 1.35;
    d += `${i ? "L" : "M"}${towards(i - 1, i % 2 ? long : r)}Q${a.toFixed(1)} ${b.toFixed(1)} ${towards(i + 1, i % 2 ? r : long)}`;
  }
  return `${d}Z`;
}
