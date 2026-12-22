(() => {
  const A = __ASSETS__, O = window.__fx || {};
  document.getElementById("fx-css")?.remove(); document.querySelectorAll(".fx").forEach((e) => e.remove());
  const st = document.createElement("style"); st.id = "fx-css"; st.textContent = A.css; document.head.append(st);
  const mk = (cls, html = "") => { const e = document.createElement("div"); e.className = "fx " + cls; e.setAttribute("aria-hidden", "true"); e.innerHTML = html; return e; };
  const put = (e, near, css) => { const p = near.parentElement; if (getComputedStyle(p).position === "static") p.style.position = "relative"; const r = near.getBoundingClientRect(), q = p.getBoundingClientRect(); Object.assign(e.style, { position: "absolute" }, css(r, r.left - q.left - p.clientLeft, r.top - q.top - p.clientTop)); p.append(e); return e; };
  let s = O.seed || 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const suits = ["spade", "heart", "club", "diamond"], done = {};
  if (O.snow !== false) {
    const kinds = [...Array(26).fill(0), ...Array(14).fill(1), ...Array(9).fill(2)];
    document.body.append(mk("fx-snow", kinds.map((k, i) => { const z = [3 + R() * 1.8, 5 + R() * 2.5, 30 + R() * 16][k], d = [6 + R() * 1.6, 4.6 + R() * 1.5, 5.4 + R() * 1.6][k]; return `<b style="left:${((i * 61.8 + R() * 14) % 97).toFixed(1)}%;--d:${d.toFixed(1)}s;--w:${(((i * 0.618) % 1) * 3.2).toFixed(2)}s;opacity:${[0.7, 0.9, 0.8][k]}"><i class="${k === 2 ? "fl" : "dt"}" style="width:${z.toFixed(1)}px;height:${z.toFixed(1)}px;--s:${(2.4 + R() * 2.5).toFixed(1)}s;${k === 2 ? `background-image:${A.flakes[suits[i % 4]]}` : ""}"></i></b>`; }).join("")));
  }
  const head = document.querySelector("header") || document.querySelector("nav");
  if (head && O.lights !== false) { head.append(mk("fx-lights", A.lights.map((u) => `<i style="background-image:${u}"></i>`).join(""))); done.head = head.tagName + " " + Math.round(head.getBoundingClientRect().height); }
  const hatOn = (a, k = 0.8, svg = A.hat) => { const w = a.getBoundingClientRect().width * k; return put(mk("fx-hat", svg), a, (r, l, t) => ({ width: w + "px", left: l + r.width * 0.03 + "px", top: t - w * 0.53 + "px", transform: "rotate(-13deg)", zIndex: 3, opacity: getComputedStyle(a).opacity })); };
  const logo = head?.querySelector("svg, img"); if (logo) hatOn(logo, 0.84);
  if (O.hats !== false) { const av = [...document.querySelectorAll('[class*="overflow-hidden"][class*="flex-shrink-0"]')].filter((e) => e.querySelector("img") && e.offsetWidth >= 28 && e.offsetWidth < 170); av.forEach((a) => hatOn(a)); done.hats = av.length; }
  const cap = (w, seed, { up = 7, down = 6, step = 22, edge = 8 } = {}) => {
    let q = seed * 7919; const r = () => (q = (q * 16807) % 2147483647) / 2147483647, B = 12, P = [[edge - 4, B + 3.5]];
    for (let x = edge + 3; x < w - edge - 3; x += step * (0.7 + r() * 0.7)) P.push([x, B - 2.5 - r() * (up - 2.5)]);
    P.push([w - edge + 4, B + 3.5]);
    for (let x = w - edge - 7; x > edge + 7; x -= step * (0.5 + r() * 0.6)) P.push([x, B + 1 + r() * down]);
    const n = P.length, f = (v) => v.toFixed(1); let d = `M${f(P[0][0])} ${f(P[0][1])}`;
    for (let i = 0; i < n; i++) { const [a, b, c, e] = [-1, 0, 1, 2].map((k) => P[(i + k + n) % n]); d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`; }
    return `<svg viewBox="0 0 ${f(w)} 26" style="width:${f(w)}px;height:26px"><defs><linearGradient id="fxc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FDFEFF"/><stop offset=".55" stop-color="#DCE9F6"/><stop offset="1" stop-color="#A9C1DA"/></linearGradient></defs><path d="${d}Z" fill="url(#fxc)"/></svg>`;
  };
  const capOn = (c, o = {}) => put(mk("fx-cap", cap(c.getBoundingClientRect().width, o.seed || 3, o)), c, (r, l, t) => ({ left: l + "px", top: t - 12 + "px", width: r.width + "px", zIndex: 2 }));
  const bar = [...document.querySelectorAll("nav")].find((n) => getComputedStyle(n).position === "fixed" && Math.abs(n.getBoundingClientRect().bottom - innerHeight) < 4);
  if (bar && O.drift !== false) { const w = bar.getBoundingClientRect().width, e = mk("fx-cap", cap(w + 16, 5, { up: 9, down: 2, step: 34, edge: 0 })); Object.assign(e.style, { position: "absolute", left: "-8px", top: "-12px", width: w + 16 + "px", zIndex: 0 }); bar.append(e); done.bar = true; }
  window.__fxTools = { cap, capOn, hatOn, put, mk, A };
  return JSON.stringify(done);
})()
