// The vault door swinging open after you log in: a film with the door on its left three quarters and the shape of the
// hole on the rest, so the real page shows through the hole and grows as you walk in.

import { doorsMove, hang } from "./doors";

const FPS = 60;
const END = 330;
/** From this picture on there's a hole to see through, and from the next the page behind may start moving. */
const HOLE = 114;
const GO = 168;
/** How big the page looks and how far down it starts, every six pictures from 144, following the camera in the film. */
const WALK = [[0.8783, 0.0782], [0.8783, 0.0782], [0.8785, 0.078], [0.8793, 0.0773], [0.8806, 0.0763], [0.8823, 0.0749], [0.8845, 0.0732], [0.8872, 0.0712], [0.8902, 0.0688], [0.8937, 0.0662], [0.8976, 0.0634], [0.9019, 0.0603], [0.9066, 0.0571], [0.9116, 0.0536], [0.917, 0.05], [0.9227, 0.0463], [0.9287, 0.0424], [0.935, 0.0385], [0.9415, 0.0345], [0.9481, 0.0305], [0.9548, 0.0265], [0.9615, 0.0225], [0.968, 0.0187], [0.9743, 0.015], [0.9803, 0.0115], [0.9857, 0.0083], [0.9905, 0.0055], [0.9944, 0.0032], [0.9975, 0.0015], [0.9993, 0.0004], [1, 0], [1, 0]];
const clamp = (v: number) => Math.min(1, Math.max(0, v));

const CORNERS = "attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}";
const FILM = `precision mediump float;varying vec2 p;uniform sampler2D v;uniform float lit;uniform float shut;
float hole(vec2 q){q=clamp(q,vec2(.004,.004),vec2(.996,.996));return smoothstep(.08,.92,texture2D(v,vec2(.75+q.x*.25,q.y*0.33346)).r);}
void main(){vec3 c=texture2D(v,vec2(clamp(p.x,.001,.999)*.75,p.y)).rgb;float m=max(hole(p),shut),e=0.;
for(int i=0;i<12;i++){float t=float(i)*.5236;vec2 d=vec2(cos(t),sin(t)*.4615);e+=hole(p+d*.035)*.5+hole(p+d*.085)*.5;}e=clamp(e/12.,0.,1.);
float k=max(1.-lit,min(1.,e*1.5));vec3 g=vec3(.05,.30,.03)*e*e;gl_FragColor=vec4(c*m+g*(1.-m),m+(1.-m)*k);}`;

let film: Promise<string> | null = null;
let shut: HTMLImageElement | null = null;

/** Fetched while they type, so the door's ready when they're let in. */
export function readyLoginDoor() {
  if (film || !doorsMove()) return;
  shut = Object.assign(new Image(), { src: "/vault/login/shut.webp", alt: "" });
  film = fetch("/vault/login/door.mp4").then(async (r) => {
    if (!r.ok) throw new Error("No film");
    return URL.createObjectURL(await r.blob());
  });
  film.catch(() => {
    film = null;
  });
}

/** Opens it onto whatever page comes next. Says no if it can't, and the door just lights up instead. */
export function openLoginDoor(): boolean {
  if (!film || !shut?.complete || !doorsMove()) return false;
  const cover = document.createElement("div");
  const canvas = document.createElement("canvas");
  const video = document.createElement("video");
  // Before asking for the chip: it draws to the size the canvas is then.
  canvas.width = 1170;
  canvas.height = 2535;
  const g = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
  if (!g) return false;

  const program = g.createProgram()!;
  for (const [kind, source] of [[g.VERTEX_SHADER, CORNERS], [g.FRAGMENT_SHADER, FILM]] as const) {
    const shader = g.createShader(kind)!;
    g.shaderSource(shader, source);
    g.compileShader(shader);
    g.attachShader(program, shader);
  }
  g.linkProgram(program);
  g.useProgram(program);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
  const a = g.getAttribLocation(program, "a");
  g.enableVertexAttribArray(a);
  g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v);
  const lit = g.getUniformLocation(program, "lit");
  const closed = g.getUniformLocation(program, "shut");

  const wide = window.innerWidth;
  const tall = (wide * 845) / 390;
  // A short phone loses the wall above the door, as the log in page does, and what's left of a long one is dark.
  const up = Math.max(0, Math.min((100 * wide) / 390, tall - window.innerHeight));
  const place = `position:absolute;left:0;top:${-up}px;width:${wide}px;height:${tall}px`;
  shut.style.cssText = place;
  canvas.style.cssText = place;
  const foot = document.createElement("i");
  foot.style.cssText = `position:absolute;inset:${tall - up - 1}px 0 0;background:#070909`;
  cover.append(shut, canvas, foot);

  const page = document.getElementById("main-content")!;
  const door = hang(cover, 80, () => {
    video.removeAttribute("src");
    g.getExtension("WEBGL_lose_context")?.loseContext();
  });
  const end = () => {
    video.pause();
    page.style.transform = page.style.transformOrigin = "";
    door.finish();
  };
  cover.onclick = () => door.arrived() && end();

  Object.assign(video, { muted: true, playsInline: true, preload: "auto", onended: end, onerror: end });
  const draw = (seconds: number) => {
    const f = seconds * FPS + 1;
    // Still on its way: the door waits, shut, until there's a page behind it.
    if (f >= HOLE - 4 && !door.arrived()) {
      if (!video.paused) video.pause();
    } else if (video.paused && !video.ended) void video.play().catch(end);
    if (f >= HOLE - 4 && door.arrived()) {
      const at = Math.min(WALK.length - 1, Math.max(0, (f - 144) / 6));
      const i = Math.min(WALK.length - 2, Math.floor(at));
      const [size, down] = WALK[i].map((v, k) => v + (WALK[i + 1][k] - v) * (at - i));
      const q = clamp((f - 150) / 174);
      const high = up * (1 - q * q * (3 - 2 * q));
      canvas.style.transform = `translateY(${up - high}px)`;
      page.style.transformOrigin = "50% 0";
      page.style.transform = `translateY(${down * tall - high}px) scale(${size})`;
    }
    foot.style.opacity = String(1 - clamp((f - 268) / 44));
    g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, video);
    g.uniform1f(lit, clamp((f - 128) / 70) ** 0.8);
    g.uniform1f(closed, f < HOLE ? 1 : 0);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    shut?.remove();
    if (f >= GO) door.reveal();
    if (f >= END - 3) end();
  };
  const loop = () => {
    if (door.over()) {
      page.style.transform = page.style.transformOrigin = "";
      return;
    }
    if (video.readyState > 1) draw(video.currentTime);
    requestAnimationFrame(loop);
  };
  film.then((src) => {
    video.src = src;
    return video.play();
  }).then(loop, end);
  return true;
}
