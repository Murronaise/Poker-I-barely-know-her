// A trophy built as a real 3D model: seventy-two pictures of it going once round, played by your finger.
// turn-<name>-0..5.webp hold twelve each. move-<name>.webp says how far each part slides between one picture and
// the next, so the graphics chip can fill in what's between them and it's smooth however slowly you turn it.

const SLIDE = `precision highp float; uniform sampler2D A, B, M; uniform vec2 ta, tb, ma, mb; uniform float t; varying vec2 p;
vec2 mv(vec2 q, vec2 at) { return (texture2D(M, (at * vec2(100., 113.) + clamp(q / 4., vec2(.5), vec2(99.5, 112.5))) / vec2(900., 904.)).rg * 255. - 128.) / 8.; }
vec3 pic(sampler2D s, vec2 q, vec2 at) { return texture2D(s, (at * vec2(400., 452.) + clamp(q, vec2(.5), vec2(399.5, 451.5))) / vec2(1600., 1356.)).rgb; }
void main() { vec2 a = p, b = p, u; for (int i = 0; i < 4; i++) { a = p - mv(a, ma) * t; b = p + mv(b, mb) * (1. - t); }
  u = a + mv(a, ma) * t - p; float wa = (1. - t) * exp(-dot(u, u)) + 1e-4; u = b - mv(b, mb) * (1. - t) - p; float wb = t * exp(-dot(u, u)) + 1e-4;
  gl_FragColor = vec4(mix(pic(A, a, ta), pic(B, b, tb), t == 0. ? 0. : wb / (wa + wb)), 1.); }`;
const CORNERS = "attribute vec2 c; varying vec2 p; void main() { p = vec2(c.x + 1., 1. - c.y) * vec2(200., 226.); gl_Position = vec4(c, 0., 1.); }";

const VIEWS = 72;
const MOVES = 6;
const at = (i: number) => [(i % 12) % 4, Math.floor((i % 12) / 4)] as const;

/**
 * Puts a turning trophy on the canvas. It goes round once by itself, then waits for a finger on `stand`, if there is one.
 * `ready` is called once there's a picture to show. Returns how to put it away.
 */
export function turntable(cv: HTMLCanvasElement, stand: HTMLElement | null, name: string, calm: boolean, ready: () => void): () => void {
  const off = new AbortController();
  const listen = { signal: off.signal };
  // Before asking for the chip: it draws to the size the canvas is then.
  cv.width = 400;
  cv.height = 452;
  const gl = cv.getContext("webgl", { alpha: false, antialias: false, depth: false });
  const flat = gl ? null : cv.getContext("2d"); // no graphics chip to ask: the pictures alone, in steps
  const textures: (WebGLTexture | undefined)[] = [];
  const images: (HTMLImageElement | undefined)[] = [];
  let U: Record<string, WebGLUniformLocation | null> = {};
  let shown = "";
  // `goal` is where it's been turned to, `angle` is what's shown, a moment behind. In degrees.
  let goal = 0, angle = 0, speed = 0, held = false, first = -1, frame = 0, last = 0;

  const start = () => {
    if (!gl) return;
    const program = gl.createProgram()!;
    for (const [kind, source] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, SLIDE]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const c = gl.getAttribLocation(program, "c");
    gl.enableVertexAttribArray(c);
    gl.vertexAttribPointer(c, 2, gl.FLOAT, false, 0, 0);
    U = Object.fromEntries(["A", "B", "M", "ta", "tb", "ma", "mb", "t"].map((k) => [k, gl.getUniformLocation(program, k)]));
    ["A", "B", "M"].forEach((k, i) => gl.uniform1i(U[k], i));
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    images.forEach((_, k) => keep(k));
  };
  const keep = (k: number) => {
    const image = images[k];
    if (!gl || !image) return;
    const texture = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    textures[k] = texture;
    shown = "";
  };
  const load = async (k: number) => {
    const image = new Image();
    image.src = `/vault/turn/${k < MOVES ? `turn-${name}-${k}` : `move-${name}`}.webp`;
    await image.decode();
    if (off.signal.aborted) return;
    images[k] = image;
    keep(k);
  };

  const draw = () => {
    const x = (((angle / 5) % VIEWS) + VIEWS) % VIEWS;
    let k = Math.floor(x);
    let t = x - k;
    const sheet = (i: number) => Math.floor((i % VIEWS) / 12);
    if (!gl || !images[MOVES] || !images[sheet(k + 1)] || t < 0.004 || t > 0.996) {
      k = Math.round(x) % VIEWS;
      t = 0;
    }
    const key = `${k}/${t}`;
    if (!images[sheet(k)] || key === shown) return;
    const next = (k + 1) % VIEWS;
    if (flat) {
      flat.drawImage(images[sheet(k)]!, at(k)[0] * 400, at(k)[1] * 452, 400, 452, 0, 0, 400, 452);
    } else if (gl && !gl.isContextLost()) {
      const a = textures[sheet(k)]!;
      [a, t ? textures[sheet(next)]! : a, textures[MOVES] ?? a].forEach((texture, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, texture);
      });
      gl.uniform2f(U.ta, ...at(k));
      gl.uniform2f(U.tb, ...at(next));
      gl.uniform2f(U.ma, k % 9, Math.floor(k / 9));
      gl.uniform2f(U.mb, next % 9, Math.floor(next / 9));
      gl.uniform1f(U.t, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else return;
    shown = key;
  };

  // Only runs while something's moving.
  const go = () => {
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(step);
    }
  };
  const step = (now: number) => {
    const dt = Math.max(0, Math.min(50, now - last));
    last = now;
    frame = 0;
    if (held) first = -1;
    else if (first >= 0) {
      first = Math.min(1, first + dt / 1900);
      goal = 360 * (1 - (1 - first) ** 3);
      if (first === 1) {
        first = -1;
        goal = 0;
        angle -= 360;
      }
    } else if (speed) {
      goal += speed * dt;
      speed *= Math.exp(-dt / 520);
      if (Math.abs(speed) < 0.0015) speed = 0;
    }
    angle += (goal - angle) * (1 - Math.exp(-dt / 40));
    if (Math.abs(goal - angle) < 0.02) angle = goal;
    draw();
    if (held || first >= 0 || speed || angle !== goal) frame = requestAnimationFrame(step);
  };

  let x0 = 0, from = 0, lastX = 0, lastT = 0;
  stand?.addEventListener("pointerdown", (e) => {
    if (e.button || (e.target as Element).closest("button,a")) return;
    x0 = lastX = e.clientX;
    from = goal;
    lastT = e.timeStamp;
    speed = 0;
    held = true;
    stand!.setPointerCapture(e.pointerId);
    go();
  }, listen);
  stand?.addEventListener("pointermove", (e) => {
    if (!held) return;
    const dt = Math.max(1, e.timeStamp - lastT);
    speed = speed * 0.5 + (0.5 * (e.clientX - lastX) * 0.95) / dt;
    lastX = e.clientX;
    lastT = e.timeStamp;
    goal = from + (e.clientX - x0) * 0.95;
  }, listen);
  const letGo = (e: PointerEvent) => {
    if (!held) return;
    held = false;
    if (calm || e.timeStamp - lastT > 90) speed = 0;
    go();
  };
  stand?.addEventListener("pointerup", letGo, listen);
  stand?.addEventListener("pointercancel", letGo, listen);
  cv.addEventListener("webglcontextlost", (e) => e.preventDefault(), listen);
  cv.addEventListener("webglcontextrestored", () => { start(); draw(); }, listen);

  start();
  void (async () => {
    try {
      await load(0);
      if (off.signal.aborted) return;
      draw();
      ready();
      await Promise.all([1, 2, 3, 4, 5].map(load).concat(load(MOVES).catch(() => {})));
      if (off.signal.aborted || calm || held || goal) return;
      first = 0;
      go();
    } catch {
      // No signal: the still picture underneath is enough.
    }
  })();

  return () => {
    off.abort();
    cancelAnimationFrame(frame);
    textures.forEach((texture) => texture && gl?.deleteTexture(texture));
  };
}
