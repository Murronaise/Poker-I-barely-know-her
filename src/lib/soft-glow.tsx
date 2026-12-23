// Soft glows and shadows for the pictures drawn on the server.
//
// A real blur (box-shadow, text-shadow, an SVG blur) makes the server repaint the
// whole picture: 60 ms for a small one on a good computer, half a second for a big
// one. These are gradients that follow the same curve, so they look the same and
// take a few milliseconds. `blur` means what it does in CSS.
//
// They go inside an <svg>, where Satori doesn't allow components, so call them as
// plain functions: {circleGlow({ ... })}. Each needs its own `id`.

type Glow = { id: string; blur: number; color: string; opacity: number };

/** How strong a blurred stripe is, `d` from its middle: 1 deep inside a wide one, 0.5 at its edge. */
export function blurredStripe(d: number, width: number, blur: number): number {
  // The bell curve's running total, to within 0.0002.
  const upTo = (z: number) => 1 / (1 + Math.exp(-0.07056 * z ** 3 - 1.5976 * z));
  return upTo((d + width / 2) / (blur / 2)) - upTo((d - width / 2) / (blur / 2));
}

/** How strong a blurred disc is, `d` from its middle: a stripe's strength, added up slice by slice. */
export function blurredDisc(d: number, r: number, blur: number): number {
  const slices = 60;
  const step = (2 * r) / slices;
  let sum = 0;
  for (let i = 0; i < slices; i++) {
    const x = (i + 0.5) * step - r;
    const across = Math.exp(-(((x - d) / (blur / 2)) ** 2) / 2);
    sum += across * blurredStripe(0, 2 * Math.sqrt(r * r - x * x), blur);
  }
  return (sum * step) / ((blur / 2) * Math.sqrt(2 * Math.PI));
}

/** Gradient stops that follow a curve from `from` to `to`, for a gradient that ends at `to`. */
function stops({ color, opacity }: Glow, strength: (d: number) => number, from: number, to: number) {
  const count = 10;
  return Array.from({ length: count + 1 }, (_, i) => {
    const d = from + ((to - from) * i) / count;
    return <stop key={i} offset={(d / to).toFixed(4)} stopColor={color} stopOpacity={(opacity * strength(d)).toFixed(4)} />;
  });
}

/** What `box-shadow: 0 0 <blur>px` puts round a circle. The circle itself is left clear. */
export function circleGlow({ cx, cy, r, ...glow }: Glow & { cx: number; cy: number; r: number }) {
  const { id, blur } = glow;
  const end = r + blur * 1.55;
  return (
    <g key={id}>
      <radialGradient id={id} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={end}>
        {stops(glow, (d) => blurredDisc(d, r, blur), r, end)}
      </radialGradient>
      <circle cx={cx} cy={cy} r={(r + end) / 2} fill="none" stroke={`url(#${id})`} strokeWidth={end - r} />
    </g>
  );
}

type Box = { x: number; y: number; w: number; h: number; round: number };

/** The same for a box with rounded corners. `drop` moves it down, for a shadow: `0 <drop>px <blur>px`. */
export function boxGlow({ x, y, w, h, round, drop = 0, ...glow }: Glow & Box & { drop?: number }) {
  const { id, blur } = glow;
  const reach = Math.ceil(blur * 1.55);
  // Blurring rounds a corner off further, so it fades out from a point further in.
  const inset = Math.round(Math.hypot(round, blur * 0.9));
  const [inX, inY] = [Math.min(inset, w / 2), Math.min(inset, h / 2)];
  const [cx, cy, rx, ry] = [w / 2 - inX, h / 2 - inY, inX + reach, inY + reach];
  const fade = stops(glow, (d) => blurredStripe(cy + d, h, blur), 0, ry);
  // One quarter, measured from the middle of the glow, then its three reflections:
  // a corner, and half of each side next to it.
  const quarter = (flipX: number, flipY: number) => {
    const [side, edge] = [w / 2, h / 2 - drop * flipY]; // where the box itself ends
    return (
      <g key={`${flipX} ${flipY}`} transform={`scale(${flipX} ${flipY})`}>
        <path
          d={`M${cx} ${edge}H${side - round}A${round} ${round} 0 0 0 ${side} ${edge - round}V${cy}H${cx + rx}V${cy + ry}H${cx}z`}
          fill={`url(#${id}-corner)`}
        />
        <path d={`M0 ${edge}H${cx}V${cy + ry}H0z`} fill={`url(#${id}-end)`} />
        <path d={`M${side} 0H${cx + rx}V${cy}H${side}z`} fill={`url(#${id}-side)`} />
      </g>
    );
  };
  return (
    <g key={id} transform={`translate(${x + w / 2} ${y + h / 2 + drop})`} shapeRendering="crispEdges">
      <radialGradient id={`${id}-corner`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={ry} gradientTransform={`translate(${cx} ${cy}) scale(${rx / ry} 1)`}>
        {fade}
      </radialGradient>
      <linearGradient id={`${id}-end`} gradientUnits="userSpaceOnUse" x1="0" y1={cy} x2="0" y2={cy + ry}>
        {fade}
      </linearGradient>
      <linearGradient id={`${id}-side`} gradientUnits="userSpaceOnUse" x1={cx} y1="0" x2={cx + rx} y2="0">
        {fade}
      </linearGradient>
      {quarter(1, 1)}
      {quarter(-1, 1)}
      {quarter(1, -1)}
      {quarter(-1, -1)}
    </g>
  );
}
