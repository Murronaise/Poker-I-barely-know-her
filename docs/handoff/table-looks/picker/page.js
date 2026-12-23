{
  const LOOKS = /*LOOKDATA*/{}, ART = /*NIGHTART*/{};
  const FELTS = { green: "Classic green", blue: "Midnight blue", red: "Burgundy", purple: "Royal purple", black: "High roller", pink: "Flamingo" };
  const BACKS = { neon: "Neon", red: "Vegas red", blue: "Vegas blue", gold: "High roller", harlequin: "Harlequin", flamingo: "Flamingo" };
  const NIGHTS = { christmas: ["Christmas", "On by itself in December"], halloween: ["Halloween", "On by itself, last week of October"], birthday: ["Birthday", "Whose birthday is it?"] };
  const PLAYERS = ["Alex", "Sam", "Jo", "Max"];
  const $ = (id) => document.getElementById(id), all = (q, from = document) => [...from.querySelectorAll(q)], root = document.documentElement;
  const phone = document.querySelector(".phone"), sheet = $("sheet"), details = document.querySelector("#live-timer-details"), strip = document.querySelector("[data-t=strip]"), bar = [...document.querySelectorAll("#v-table button")].find((e) => /end game/i.test(e.textContent)).closest(".sticky, .fixed"); bar.dataset.t = "bar";
  const SPECIAL = { jumper: "Christmas jumper", halloween: "Carved spade", birthday: "Balloons" };
  const now = { felt: "blue", back: "red", usual: "red", night: "", star: "", tab: "table", covered: true, today: false, open: true };

  // The app's own buttons that do something here
  const holder = document.createElement("template"); holder.innerHTML = /*MENU*/""; const menu = holder.content.firstElementChild;
  const items = all("[role=menuitem]", menu), entry = items.find((e) => /cast to tv/i.test(e.textContent)).cloneNode(true); entry.id = "look-entry";
  entry.innerHTML = `<span class="${items[0].firstElementChild.className}"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#67e8f9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="#67e8f9"/><circle cx="17.5" cy="10.5" r=".5" fill="#67e8f9"/><circle cx="6.5" cy="12.5" r=".5" fill="#67e8f9"/><circle cx="8.5" cy="7.5" r=".5" fill="#67e8f9"/></svg></span> Table look`;
  items.find((e) => /cast to tv/i.test(e.textContent)).after(entry);
  // The three rows of the picker
  const paint = (e, look) => { const l = LOOKS[look]; for (const k of ["c", "d", "trim", "suits", "tile"]) e.style.setProperty("--" + k, l[k]); };
  const option = (box, cls, id, name, click) => { const e = document.createElement("button"); e.type = "button"; e.className = cls; e.dataset.id = id; e.setAttribute("role", "radio"); e.setAttribute("aria-label", name); e.onclick = click; box.append(e); return e; };
  for (const [id, name] of Object.entries(FELTS)) paint(option($("felts"), "felt", id, name, () => set({ felt: id, night: "", back: BACKS[now.back] ? now.back : now.usual, today: false })), id);
  const cardBack = (id, name) => { const e = option($("backs"), "back", id, name, () => { set({ back: id, usual: BACKS[id] ? id : now.usual, today: false }); if (now.tab !== "hand") { if (now.tab !== "table") show("table"); deal(); } }); e.style.setProperty("--art", `var(--b-${id})`); return e; };
  for (const [id, name] of Object.entries(BACKS)) cardBack(id, name);
  for (const [id, [name]] of Object.entries(NIGHTS)) { const e = option($("nights"), "felt", id, name, () => { const off = now.night === id && !now.today; set({ night: off ? "" : id, back: off ? now.usual : LOOKS[id].goes, today: false }); }); paint(e, id); e.style.setProperty("--art", ART[id]); e.innerHTML = `<i></i><span>${name}</span>`; }
  for (const name of PLAYERS) { const e = option($("who"), "", name, name, () => { set({ star: now.star === name ? "" : name }); if (now.star) reveal(name); }); e.textContent = name; }

  const set = (change) => {
    Object.assign(now, change); const look = now.night || now.felt;
    if (now.today) { delete root.dataset.look; delete root.dataset.back; } else { root.dataset.look = look; root.dataset.back = now.back; }
    // A special night brings its own card, shown first in the row
    const own = now.night ? LOOKS[now.night].goes : ""; all("[data-own]", $("backs")).forEach((e) => e.dataset.id !== own && e.remove());
    if (own && !$("backs").querySelector("[data-own]")) { const e = cardBack(own, SPECIAL[own]); e.dataset.own = ""; $("backs").prepend(e); }
    const mark = (box, id) => all("[role=radio]", $(box)).forEach((e) => e.setAttribute("aria-checked", String(!now.today && e.dataset.id === id)));
    mark("felts", now.night ? "" : now.felt); mark("backs", now.back); mark("nights", now.night); mark("who", now.star);
    $("n-felt").textContent = now.today ? "" : now.night ? NIGHTS[now.night][0] : FELTS[now.felt]; $("n-back").textContent = now.today ? "" : BACKS[now.back] ?? SPECIAL[now.back];
    $("n-night").textContent = now.night && !now.today ? NIGHTS[now.night][1] : ""; $("who").hidden = now.night !== "birthday" || now.today; $("now").setAttribute("aria-pressed", String(now.today));
    // The birthday person's hat and gold seat
    const theirs = (row) => !!now.star && !!row && all("*", row).some((e) => !e.children.length && e.textContent.trim() === now.star);
    all("[data-t=hat]").forEach((h) => h.toggleAttribute("data-star", theirs(h.closest("[data-t=seat],[data-t=gone],li")))); all("[data-t=seat]").forEach((s) => s.toggleAttribute("data-star", theirs(s)));
    slide();
  };
  const say = () => {
    $("hint").textContent = now.today ? "This is how the app looks today. Tap Today again to go back." : now.open ? "A draft with made-up players. Tap anything below to try it." : "Tap ••• on the table, then Table look, to bring the picker back.";
    $("note").textContent = now.tab === "watch" ? "This is a player’s phone" : "Players and the TV see it too";
  };
  const open = (yes) => { now.open = yes; slide(); };
  // Today's app has no picker, so it slides away
  const slide = () => { const shut = !now.open || now.today; sheet.toggleAttribute("data-shut", shut); entry.style.display = now.today ? "none" : ""; room(); say(); };
  // Leaves room to scroll the last of the page above the picker
  const room = () => phone.style.setProperty("--room", now.open && !now.today ? sheet.offsetHeight + "px" : "0px");

  // Slides the table so someone's seat, or the players' clock, shows above the picker
  const reveal = (name) => { if (now.tab !== "table") show("table"); const v = $("v-table"), seat = all("[data-t=seat]", v).find((s) => s.dataset.who === name); if (!seat) return; const top = phone.getBoundingClientRect().top, r = seat.getBoundingClientRect(), low = now.open ? sheet.offsetTop : v.clientHeight - 150; if (r.bottom - top > low - 10 || r.top - top < 80) v.scrollBy({ top: r.bottom - top - low + 14, behavior: "smooth" }); };

  const timer = (yes) => { details.style.display = yes ? "" : "none"; strip.lastElementChild.firstChild.data = yes ? "Hide timer" : "Show timer"; strip.lastElementChild.lastElementChild.style.rotate = yes ? "" : "0deg"; strip.setAttribute("aria-expanded", String(yes)); };
  const show = (tab) => {
    now.tab = tab; const view = tab === "timer" ? "table" : tab === "hand" ? (now.covered ? "cover" : "hand") : tab;
    all(".view").forEach((v) => (v.hidden = v.id !== "v-" + view)); all("[role=tab]").forEach((t) => t.setAttribute("aria-selected", String(t.id === "t-" + tab)));
    if (tab === "table") { timer(false); $("v-table").scrollTop = 0; }
    if (tab === "timer") { timer(true); $("v-table").scrollTop += details.getBoundingClientRect().top - phone.getBoundingClientRect().top - 78; }
    if (tab === "watch") $("v-watch").scrollTop += $("v-watch").querySelector("[data-t=clock]").getBoundingClientRect().top - phone.getBoundingClientRect().top - 84;
    menu.remove(); say();
  };
  for (const t of all("[role=tab]")) t.onclick = () => show(t.id.slice(2));
  $("done").onclick = () => open(false); $("now").onclick = () => set({ today: !now.today });

  // The table slides up to show the whole menu, and back when it shuts
  let was = 0; const away = () => { menu.remove(); $("v-table").scrollTo({ top: was, behavior: "smooth" }); };
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("button, a"); const label = b ? (b.getAttribute("aria-label") || b.innerText).trim().toLowerCase() : ""; const inApp = b && phone.contains(b) && !sheet.contains(b);
    if (inApp && label === "more table tools") { if (menu.isConnected) away(); else { was = $("v-table").scrollTop; b.parentElement.append(menu); open(false); const over = menu.getBoundingClientRect().bottom - (phone.getBoundingClientRect().bottom - bar.offsetHeight) + 8; if (over > 0) $("v-table").scrollBy({ top: over, behavior: "smooth" }); } return; }
    if (inApp && b === entry) { away(); open(true); return; }
    if (inApp && /hand helper/.test(label) && !b.closest("[role=dialog]")) return show("hand");
    if (menu.isConnected && !menu.contains(ev.target)) away();
    if (!inApp) return;
    if (/^(cover|uncover)/.test(label)) { now.covered = label.startsWith("cover"); show("hand"); }
    else if (b.closest("[role=dialog]") && /close/.test(label)) show("table");
    else if (b === strip || strip.contains(b)) timer(details.style.display === "none");
  });

  // The deal: same timing as the app's. Four cards each, round the table.
  const deal = () => {
    const box = $("deal"); box.replaceChildren(); if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = phone.getBoundingClientRect(), low = now.open && !now.today ? sheet.offsetTop : r.height, x0 = r.width / 2, y0 = 69 + (low - 69) * 0.52;
    const spots = PLAYERS.map((n) => { const a = all(`#v-table [data-deal-target="${n}"]`).map((e) => (e.firstElementChild ?? e).getBoundingClientRect()).find((q) => q.width); return a ? [a.left + a.width / 2 - r.left, a.top + a.height / 2 - r.top] : [x0, y0]; });
    const step = Math.min(0.07, 1.7 / (PLAYERS.length * 4)), when = (seat, round) => 450 + (round * PLAYERS.length + seat) * step * 1000, end = when(PLAYERS.length - 1, 3) + 200;
    const add = (tag, x, y) => { const e = document.createElement(tag); e.style.left = x + "px"; e.style.top = y + "px"; box.append(e); return e; };
    for (const n of [3, 2, 1, 0]) add("i", x0 - n * 1.5, y0 - n * 1.5).animate([{ opacity: 0, scale: 0.5, offset: 0 }, { opacity: 1, scale: 1.08, offset: 0.12 }, { opacity: 1, scale: 1, offset: 0.88 }, { opacity: 0, scale: 0.85, offset: 1 }], { duration: end + 250, fill: "both", easing: "ease-out" });
    spots.forEach(([x, y], seat) => { add("b", x, y).animate([{ opacity: 0, scale: 0.6 }, { opacity: 0.95, scale: 1, offset: 0.3 }, { opacity: 0, scale: 1.45 }], { duration: 600, delay: when(seat, 0) + 480, fill: "both", easing: "ease-out" });
      for (let round = 0; round < 4; round++) { const fan = round - 1.5, side = seat % 2 ? 1 : -1, delay = when(seat, round), c = add("i", x0, y0); const dx = x - x0 + fan * 5, dy = y - y0 + Math.abs(fan) * 1.5;
        c.animate([{ translate: "0 0" }, { translate: `${dx}px ${dy}px` }], { duration: 600, delay, fill: "both", easing: "cubic-bezier(.22,.8,.3,1)" });
        c.animate([{ rotate: side * (6 + round * 3) + "deg" }, { rotate: fan * 11 - side * 180 + "deg", offset: 0.6 }, { rotate: fan * 11 + "deg" }], { duration: 600, delay, fill: "both", easing: "ease-out" });
        c.animate([{ scale: 1, opacity: 0 }, { scale: 1.04, opacity: 1, offset: 0.06 }, { scale: 1.1, opacity: 1, offset: 0.15 }, { scale: 0.62, opacity: 1, offset: 0.7 }, { scale: 0.55, opacity: 0 }], { duration: 950, delay, fill: "both", easing: "ease-out" }); } });
    clearTimeout(deal.t); deal.t = setTimeout(() => box.replaceChildren(), end + 1500);
  };

  set({}); show("table"); open(true); addEventListener("resize", room); document.fonts?.ready.then(room); setTimeout(deal, 700);
}
