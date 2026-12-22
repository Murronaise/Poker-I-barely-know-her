// Draws the sheet from whatever names and answers it's given. Nobody real is in this file.
const svg = (d, c = "") => `<svg class="${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = { yes: svg('<path d="M20 6 9 17l-5-5"/>'), no: svg('<path d="M18 6 6 18M6 6l12 12"/>'), maybe: "?", up: svg('<path d="m18 15-6-6-6 6"/>'), go: svg('<path d="m9 18 6-6-6-6"/>', "c"),
  say: svg('<path d="M21 11.500a8.400 8.400 0 0 1-12 7.600L3 21l1.900-6A8.400 8.400 0 1 1 21 11.500z"/><path d="M12 8.500v6M9 11.500h6"/>'), send: svg('<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>') };
const face = (p) => `<span class="an-face" style="${p.photo ? `background-image:url('${p.photo}')` : ""}">${p.photo ? "" : p.name[0]}</span>`;
const row = (p, nights) => `<button class="an-row an-grid"><span class="an-who">${face(p)}<span style="min-width:0"><span class="an-name">${p.name}</span>${p.how ? `<span class="an-how">${p.how}</span>` : ""}</span></span>${nights.map((_, i) => `<span class="an-tile ${p.says[i] ? "an-" + p.says[i] : ""}">${p.says[i] ? I[p.says[i]] : "–"}</span>`).join("")}</button>`;
const opened = (p, nights) => `<div class="an-row an-open"><div class="an-who">${face(p)}<span style="min-width:0"><span class="an-name">${p.name}</span><span class="an-how">${p.ask ?? `What did ${p.name} say?`}</span></span><span class="an-chev">${svg('<path d="m18 15-6-6-6 6"/>').replace("<svg", '<svg width="20" height="20"')}</span></div>
  <div class="an-quick"><span class="an-q g">${I.yes}In for all ${nights.length}</span><span class="an-q r">${I.no}Can't do any</span></div>
  ${nights.map((n, i) => `<div class="an-night"><b>${n.day}<small>${n.date}</small></b>${[["yes", "In"], ["maybe", "Maybe"], ["no", "Out"]].map(([k, t]) => `<span class="an-b ${p.says[i] === k ? "an-" + k : ""}">${k === "maybe" ? "" : I[k]}${t}</span>`).join("")}</div>`).join("")}
  <div class="an-foot"><span>${p.foot}</span>${p.send ? `<span class="an-send">${I.send}${p.send}</span>` : ""}</div></div>`;
window.AN = {
  sheet: ({ month, dates, title, sub, nights, groups, open }) => `<div class="an-veil"><div class="an-sheet" style="--n:${nights.length}"><span class="an-grab"></span>
    <div class="an-head"><div class="an-stub"><small>${month}</small><b>${dates}</b></div><div style="min-width:0"><p class="an-title">${title}</p><p class="an-sub">${sub}</p></div><button class="an-x" aria-label="Close">${I.no.replace("<svg", '<svg width="18" height="18"')}</button></div>
    <div class="an-perf"></div><div class="an-grid an-cols"><span></span>${nights.map((n) => `<span>${n.day.slice(0, 3).toUpperCase()}<u> ${parseInt(n.date)}</u><em>${n.count} in</em></span>`).join("")}</div>
    <div class="an-list">${groups.map((g) => `<div class="an-lab">${g.label}<i>${g.people.length}</i></div>${g.people.map((p) => (p.name === open ? opened(p, nights) : row(p, nights))).join("")}`).join("")}</div></div></div>`,
  add: (left) => `<button class="an-add">${I.say}Add answers<em>${left} still to answer</em>${I.go}</button>`,
  note: (text) => `<p class="an-note">${I.say}<span>${text}</span></p>`,
};
