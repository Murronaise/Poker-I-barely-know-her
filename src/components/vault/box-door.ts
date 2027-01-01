// A night's bank box opening: the door folds back on its hinges, the tin slides out and you look down into it, and the
// night's own page is there with its tin in the same place. The light was worked out beforehand and is stored in the
// pictures, so the phone only has to draw the shapes.

import { doorsMove, hang } from "./doors";

const BOX_WIDE = 3.1;
const BOX_TALL = 1.75;
/** How much of the wall fits across the screen. */
const ACROSS = 6.26;
const SLIDE = 2.72;
const FLOOR = -0.555;
const HINGE = [-1.41, -0.385];
const FOLD = (165 * Math.PI) / 180;
/** When you start to lean over the tin, and when you've stopped. In seconds. */
const LEAN = 1.3;
const DONE = 2.4;
/** Where the chips stand in NightDrawer's own picture of the tin, in its units of a 390th of the width. */
const STAND = 309;

type V3 = [number, number, number];
const mix = (a: V3, b: V3, t: number) => a.map((v, i) => v + (b[i] - v) * t) as V3;
const gentle = (t: number) => ((t = Math.max(0, Math.min(1, t))), t * t * t * (t * (6 * t - 15) + 10));
const soft = (t: number) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));

function times(a: Float32Array, b: Float32Array) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}

/** Everything in front of an eye at `e` looking at `t`, `wide` being how far to the side it sees. */
function camera(e: V3, t: V3, wide: number, shape: number) {
  const unit = (v: V3) => v.map((x) => x / Math.hypot(...v)) as V3;
  const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = unit([t[0] - e[0], t[1] - e[1], t[2] - e[2]]);
  const s = unit(cross(f, [0, 0, 1]));
  const u = cross(s, f);
  const near = 0.5;
  const far = 60;
  return times(
    new Float32Array([1 / wide, 0, 0, 0, 0, shape / wide, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, (-2 * far * near) / (far - near), 0]),
    new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, e), -dot(u, e), dot(f, e), 1]),
  );
}

const SOLID = [
  "layout(location=0)in vec3 p;layout(location=1)in vec2 u;uniform mat4 M;uniform vec3 o;uniform float ra;out vec2 v;out vec3 w;void main(){v=u;w=p*4.095875;vec2 d=w.xy-vec2(-1.41,-.385);float C=cos(ra),S=sin(ra);w.xy=vec2(-1.41,-.385)+vec2(d.x*C+d.y*S,d.y*C-d.x*S);w+=o;gl_Position=M*vec4(w,1.);}",
  "in vec2 v;in vec3 w;uniform sampler2D A,B;uniform float k,g,sh,al,bx,bz,dr;uniform vec2 R;uniform vec3 tint;uniform float lo;out vec4 c;void main(){vec3 q=mix(texture(A,v).rgb,texture(B,v).rgb,k);float y=gl_FragCoord.y/R.y;q*=tint*g*mix(1.,lo+(1.25-lo)*smoothstep(-.05,1.05,y),1.-sh*.4);vec2 d=vec2(abs(w.x-bx),bz-.72-w.z);q*=1.-sh*.8*smoothstep(1.75,1.2,d.x)*smoothstep(-.12,.12,d.y)*smoothstep(3.6,.2,d.y)*step(-.6,w.y);q*=1.-.55*dr*smoothstep(bx-4.7,bx-3.9,w.x)*smoothstep(bx-1.3,bx-1.6,w.x)*smoothstep(1.25,.55,abs(w.z-bz+.18));c=vec4(q,al);}",
];
const WORDS = [
  "layout(location=0)in vec2 p;uniform mat4 M;uniform vec3 o,ux,uz;out vec2 v;void main(){v=p*vec2(.5,-.5)+.5;gl_Position=M*vec4(o+ux*p.x+uz*p.y,1.);}",
  "in vec2 v;uniform sampler2D A;uniform float al;out vec4 c;void main(){c=texture(A,v)*al;}",
];

/** What's written on the front: the date engraved on the plate, who won, and how much. */
export type Front = { on: string; who: string; amount: string };

/** 512 by 320, of which 210 dots are one of the box's units and 3.37 are one on the phone. */
function write({ on, who, amount }: Front) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 320;
  const g = c.getContext("2d")!;
  const unit = 209.8;
  const put = (words: string, x: number, z: number, sizes: number[], colour: string, right = false, room = 480) => {
    const set = (px: number) => {
      g.font = `700 ${px * 3.37}px ${getComputedStyle(document.body).fontFamily}`;
      return g.measureText(words).width;
    };
    const px = sizes.find((s) => set(s) <= room) ?? sizes[sizes.length - 1];
    const wide = set(px);
    if (wide > room) set((px * room) / wide);
    g.textAlign = right ? "right" : "left";
    g.fillStyle = colour;
    g.fillText(words, 256 + (x - 0.06) * unit, 160 - z * unit);
    return Math.min(wide, room);
  };
  g.shadowColor = "#ffe3a880";
  g.shadowOffsetY = 2.5;
  put(on, -0.98, 0.27, [15.5], "#0d0802");
  g.shadowColor = "#000";
  g.shadowBlur = 8;
  g.shadowOffsetY = 0;
  const wide = amount ? put(amount, 1.24, -0.38, [24, 20], "#7dff62", true, 250) : 0;
  put(who, -1.1, -0.38, [18, 15.5, 14], "#fbf2e0", false, 2.34 * unit - wide - 27);
  return c;
}

type Shapes = Record<"TRAY" | "CAV" | "LIP" | "DOOR" | "FRAME", [points: string, order: string]>;
const PICTURES = ["shut", "near", "open", "in"] as const;

async function make() {
  const [shapes, ...pictures] = await Promise.all([
    fetch("/vault/box/shapes.json").then((r) => r.json() as Promise<Shapes>),
    ...PICTURES.map(async (name) => {
      const r = await fetch(`/vault/box/${name}.webp`);
      return createImageBitmap(await r.blob(), { imageOrientation: "flipY", premultiplyAlpha: "none" });
    }),
  ]);
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("No graphics chip");

  const program = ([vertex, fragment]: string[]) => {
    const p = gl.createProgram()!;
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, `#version 300 es\nprecision highp float;${source}`);
      gl.compileShader(shader);
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(p, i)!;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };
  const solid = program(SOLID);
  const words = program(WORDS);

  const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const mesh = Object.fromEntries(
    Object.entries(shapes).map(([name, [points, order]]) => {
      const shape = gl.createVertexArray();
      gl.bindVertexArray(shape);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, bytes(points), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.SHORT, true, 12, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 12, 8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      const o = bytes(order);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, o, gl.STATIC_DRAW);
      return [name, { shape, count: o.length / 2 }];
    }),
  );
  const square = gl.createVertexArray();
  gl.bindVertexArray(square);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  const texture = (picture: TexImageSource, seeThrough = false) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, seeThrough);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (sharp) gl.texParameteri(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  };
  const light = Object.fromEntries(PICTURES.map((name, i) => [name, texture(pictures[i])])) as Record<(typeof PICTURES)[number], WebGLTexture>;
  pictures.forEach((p) => p.close());
  gl.enable(gl.DEPTH_TEST);

  let front: WebGLTexture | null = null;
  /**
   * One moment of it. `col` is 0 or 1 across, `high` is how far up the screen from its middle the box is (in the
   * wall's units), and `stand` is how many dots down the screen the chips will be standing once you've leant over.
   */
  const draw = (t: number, col: number, high: number, stand: number) => {
    const [W, H] = [canvas.width, canvas.height];
    const x = col * BOX_WIDE;
    const swung = gentle(t / 0.8);
    const out = gentle((t - 0.6) / 0.85);
    const closer = gentle((t - 0.2) / 1.1);
    const over = gentle((t - LEAN) / (DONE - LEAN));
    const eye = mix(mix([1.55, -17, -high], [x, -8.6, 9.6], closer), [x, -7, 1.5], over);
    const look = mix(mix([1.55, 0, -high], [x, -1.5, -0.35], closer), [x, -0.85, -0.24], over);
    const M = camera(eye, look, 0.1841 + 0.0204 * over, W / H);
    if (over) {
      // Slides the picture up or down so its tin ends exactly over the one on the page.
      const end = camera([x, -7, 1.5], [x, -0.85, -0.24], 0.2045, W / H);
      const [y, z] = [1.95 - SLIDE, FLOOR];
      const down = (1 - (end[1] * x + end[5] * y + end[9] * z + end[13]) / (end[3] * x + end[7] * y + end[11] * z + end[15])) / 2;
      const shift = 2 * (down - stand / H) * over;
      for (let c = 0; c < 4; c++) M[c * 4 + 1] += shift * M[c * 4 + 3];
    }

    gl.viewport(0, 0, W, H);
    gl.clearColor(0.012, 0.014, 0.015, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const { u } = solid;
    gl.useProgram(solid.p);
    gl.uniformMatrix4fv(u.M, false, M);
    gl.uniform2f(u.R, W, H);
    gl.uniform1i(u.A, 0);
    gl.uniform1i(u.B, 1);
    gl.uniform1f(u.bx, x);
    gl.uniform1f(u.bz, 0);
    gl.uniform1f(u.ra, 0);
    gl.uniform1f(u.lo, 0.92);
    gl.uniform1f(u.dr, swung);
    gl.uniform1f(u.al, 1);
    const lightBy = (a: keyof typeof light, b: keyof typeof light, k: number) => {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, light[b]);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, light[a]);
      gl.uniform1f(u.k, k);
    };
    const part = (name: string, o: V3) => {
      gl.uniform3f(u.o, ...o);
      gl.bindVertexArray(mesh[name].shape);
      gl.drawElements(gl.TRIANGLES, mesh[name].count, gl.UNSIGNED_SHORT, 0);
    };

    // The rest of the wall stays dark, and only just shows as you lean over.
    if (over) {
      lightBy("shut", "near", closer);
      gl.uniform1f(u.sh, out);
      gl.uniform1f(u.g, 1.12 * 0.26 * over);
      for (let row = -3; row < 9; row++) {
        for (let c = -1; c < 3; c++) {
          if (row === 0 && c === col) continue;
          const h = Math.abs(Math.sin((row + 9) * 12.99 + c * 78.2) * 43758.5) % 1;
          const l = 0.86 + 0.26 * h;
          gl.uniform3f(u.tint, l * (1 + 0.03 * h), l, l * (1.03 - 0.05 * h));
          const o: V3 = [c * BOX_WIDE, 0, -row * BOX_TALL];
          part("FRAME", o);
          part("DOOR", o);
        }
      }
    }

    const dim = 1.12 * (1 - 0.74 * over);
    lightBy("shut", "open", swung);
    gl.uniform1f(u.dr, 0);
    gl.uniform1f(u.sh, 0);
    gl.uniform3f(u.tint, 1, 1, 1);
    gl.uniform1f(u.g, dim * (1 - 0.88 * over));
    part("FRAME", [x, 0, 0]);
    gl.uniform1f(u.g, 1.12 * (1 - 0.6 * over));
    gl.uniform1f(u.ra, FOLD * swung);
    part("DOOR", [x, 0, 0]);
    gl.uniform1f(u.ra, 0);
    lightBy("in", "in", 0);
    gl.uniform1f(u.g, 0.8 * swung * (1 - over) ** 2);
    part("CAV", [x, 0, 0]);
    gl.uniform1f(u.g, 0.22 + 0.78 * out);
    gl.uniform3f(u.tint, 0.62, 0.66, 0.63);
    part("TRAY", [x, -SLIDE * out, 0]);

    gl.enable(gl.BLEND);
    // The tin's own front, which fades as you pass over it.
    const edge = 1 - soft((over - 0.12) / 0.5);
    if (edge > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(u.al, edge);
      gl.uniform3f(u.tint, 1.15, 1.15, 1.15);
      part("LIP", [x, -SLIDE * out, 0]);
    }
    const shown = 1 - Math.min(1, over * 1.5);
    if (shown > 0) {
      const C = Math.cos(FOLD * swung);
      const S = Math.sin(FOLD * swung);
      const [dx, dy] = [0.06 - HINGE[0], -0.386 - HINGE[1]];
      gl.useProgram(words.p);
      gl.uniformMatrix4fv(words.u.M, false, M);
      gl.uniform1i(words.u.A, 0);
      gl.uniform1f(words.u.al, shown);
      gl.uniform3f(words.u.o, x + HINGE[0] + dx * C + dy * S, HINGE[1] + dy * C - dx * S, 0);
      gl.uniform3f(words.u.ux, 1.22 * C, -1.22 * S, 0);
      gl.uniform3f(words.u.uz, 0, 0, 0.7625);
      gl.bindTexture(gl.TEXTURE_2D, front);
      gl.bindVertexArray(square);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.depthMask(true);
    }
    gl.disable(gl.BLEND);
  };
  return {
    canvas,
    draw,
    write: (f: Front) => {
      front = texture(write(f), true);
    },
    lost: () => gl.isContextLost(),
    end: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

type Box = Awaited<ReturnType<typeof make>>;
let making: Promise<void> | null = null;
let ready: Box | null = null;

/** Called once there are boxes on the screen, so one's ready before it's tapped. */
export function readyBox() {
  if (making || !doorsMove()) return;
  making = make().then(
    (box) => {
      ready = box;
    },
    () => {}, // No signal or no graphics chip: the page slides in as any other does.
  );
}

/** Opens the box that's just been tapped, while the night's page loads underneath. */
export function openBox(tapped: HTMLElement, front: Front) {
  const box = ready;
  if (!box || box.lost() || !doorsMove()) return;
  ready = making = null;

  const { canvas } = box;
  const [wide, tall] = [window.innerWidth, window.innerHeight];
  const sharp = Math.min(3, Math.max(1.5, window.devicePixelRatio || 1));
  canvas.width = Math.round(wide * sharp);
  canvas.height = Math.round(tall * sharp);
  canvas.style.cssText = "display:block;width:100%;height:100%";
  const at = tapped.parentElement!.getBoundingClientRect(); // the pair it's one of
  const high = ((tall / 2 - (at.top + at.height / 2)) / wide) * ACROSS;
  const col = tapped.dataset.right ? 1 : 0;
  box.write(front);

  const cover = document.createElement("div");
  cover.append(canvas);
  const door = hang(cover, 45, box.end); // under the bars at the top and bottom
  cover.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: "ease-out" });

  let t = 0;
  let last = 0;
  let stand = 0;
  const step = (now: number) => {
    if (door.over()) return;
    if (box.lost()) return door.finish();
    const tin = door.arrived() ? document.querySelector<HTMLElement>("[data-tin]") : null;
    t = Math.min(DONE, t + Math.min(200, now - (last || now)) / 1000); // a slow phone skips pictures, rather than taking longer
    last = now;
    // Looks into the open box until the page has come.
    if (tin) {
      const r = tin.getBoundingClientRect();
      stand = (r.top + (STAND * r.width) / 390) * sharp;
    } else t = Math.min(t, LEAN);
    box.draw(t, col, high, stand);
    if (t === DONE) return door.finish();
    requestAnimationFrame(step);
  };
  box.draw(0, col, high, 0);
  requestAnimationFrame(step);
}
