/* Share to TV, the page a TV sits on. It deals five cards until a host taps them, then keeps asking what to show.
 *
 * Old-style script on purpose: a TV's browser can be ten years old (src/lib/tv-art.test.ts checks). It might be left on
 * for weeks, so it never asks two things at once, asks less when nothing's happening, and picks itself up if it trips.
 *   draw.js      how everything looks
 *   changes.js   what's changed since the last answer
 *   moments.js   the big moments
 * What the server answers is in src/lib/tv-types.ts. */
(function () {
  "use strict";

  var tv = window.PokerTV, changes = window.PokerTVChanges, moments = window.PokerTVMoments;
  var release = document.body.getAttribute("data-v"), KEPT = "poker-tv-key";

  var frame, stage, screen, sign, video; // the page
  var memory = changes.start(), key = "", hands = 0, asleep = false; // what we know
  var queue = [], playing = null, onScreen = null, clock = null, lastSecs = -1, brokeAt = -60000; // what's on
  var asking = null, askedAt = 0, next = 0, due = 0, notBefore = 0, fails = 0, failing = 0; // talking to the server
  var lastHeard = "", quietSince = 0, lastOn = now(), newer = "", lookedAt = -60000; // what it's been saying

  /** For timing things: it never jumps, even if the TV corrects its own clock. */
  function now() { return window.performance && performance.now ? performance.now() : +new Date(); }

  // ---- Talking to the server ------------------------------------------------------------------------------------------

  function keep(value) { key = value; try { localStorage.setItem(KEPT, value); } catch (e) { /* then it's asked to connect again next time */ } }
  function kept() { try { return (/^[0-9a-f]{64}$/.exec(localStorage.getItem(KEPT)) || [""])[0]; } catch (e) { return ""; } }
  function newKey() {
    var bytes = new Uint8Array(32), out = "", i;
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    for (i = 0; i < 32; i++) out += ("0" + bytes[i].toString(16)).slice(-2);
    return out;
  }

  /** One question at a time, and never more than 8 seconds on it. `then` gets the status (0 = no answer) and what it said. */
  function send(method, then) {
    var request = new XMLHttpRequest(), limit, over = false;
    function finish(status) {
      var said = null;
      if (over) return;
      over = true;
      asking = null;
      clearTimeout(limit);
      try { said = JSON.parse(request.responseText); } catch (e) { /* somebody's wifi login page, or nothing at all */ }
      then(status, said, request);
    }
    asking = request;
    limit = setTimeout(function () { finish(0); request.abort(); }, 8000);
    request.open(method, "/api/tv/screen", true);
    request.setRequestHeader("x-tv-key", key);
    request.onreadystatechange = function () { if (request.readyState === 4) finish(request.status); };
    request.send();
  }

  /** How long until the next question. */
  function pace() {
    var on = memory.now && memory.now.show;
    if (document.hidden) return 60000;
    if (!on || on === "game" || on === "code") return 2000;
    return now() - quietSince > 1800000 && !memory.now.tonight ? 60000 : 5000;
  }
  function askIn(ms) { clearTimeout(next); due = now() + ms; next = setTimeout(ask, ms); }
  function ask() {
    clearTimeout(next);
    if (asking || asleep) return;
    if (now() < notBefore) return askIn(notBefore - now());
    var dealing = !key;
    askedAt = now();
    if (dealing) key = newKey();
    send(dealing ? "POST" : "GET", function (status, said, request) {
      if (said && said.v) newer = encodeURIComponent(said.v) === release ? "" : encodeURIComponent(said.v);
      if (status === 200 && said && said.show) {
        fails = failing = 0;
        if (dealing) { keep(key); hands++; }
        askIn(pace());
        return said.show === "deal" ? dealAgain() : heard(said);
      }
      // A new key next time: this one's no good.
      if (dealing) key = "";
      if (status === 409) return askIn(1000);
      // Only while it's waiting for cards. A TV that's connected keeps what it's showing.
      if (status === 429 && dealing) return tooMany(+request.getResponseHeader("Retry-After") || 300);
      // Keep what's on screen, and try again, a bit less often each time.
      fails++;
      if (!failing) failing = askedAt;
      askIn(Math.min(30000, pace() * Math.pow(2, fails)));
      if (!memory.now && !screen.on) waiting("Just a moment.");
    });
  }

  /** The five cards have run out, or a host's disconnected this TV. Three hands with nobody there, and it goes to sleep. */
  function dealAgain() {
    var on = memory.now && memory.now.show;
    if (on && on !== "code") { memory = changes.start(); queue = []; hands = 0; }
    key = "";
    if (hands >= 3 && on === "code") return sleep();
    askIn(0);
  }
  function tooMany(secs) {
    var mins = Math.ceil(secs / 60);
    notBefore = now() + Math.min(secs, 3600) * 1000 + 1000;
    askIn(notBefore - now());
    memory = changes.start();
    waiting("New cards in " + mins + (mins === 1 ? " minute." : " minutes."));
  }
  function waiting(text) {
    clock = null;
    if (!playing) tv.show(screen, { show: "code", cards: [], look: { cloth: "green", cards: "neon" } }, 0, { text: text });
    reveal();
  }

  function heard(answer) {
    // Once a minute is on purpose, so it isn't a gap.
    var list = changes.watch(memory, answer, +new Date(), quietSince && now() - quietSince > 1800000 ? 90000 : 30000);
    var same = JSON.stringify(answer);
    if (same !== lastHeard || answer.show === "game") { lastHeard = same; quietSince = now(); }
    if (answer.show === "game" && !(onScreen && onScreen.show === "game")) setTimeout(function () { moments.forLater(screen); }, 5000);
    onScreen = memory.now;
    if (answer.show === "game" || answer.show === "code" || answer.tonight) { lastOn = now(); if (video.paused) stayAwake(); }
    setClock(answer);
    list.forEach(function (m) {
      if (m.play === "winner") queue = [];
      m.at = now();
      queue.push(m);
    });
    if (screen.on) { if (!playing) carryOn(); return; }
    // The first thing it shows: have everything ready, then bring the lights up.
    if (!playing) {
      playing = { since: now() };
      moments.ready(moments.pictures({}, memory.now), 5000, function () { playing = null; carryOn(); reveal(); });
    }
  }
  function reveal() {
    if (screen.on) return;
    screen.on = true;
    screen.move(stage.board, null, 1, 600, "out");
  }

  // ---- The clock -----------------------------------------------------------------------------------------------------

  /** Counted down here. The server only gets a say when it's more than a second out, so it never jumps back and forth. */
  function setClock(answer) {
    var time = answer.show === "game" ? answer.clock : answer.show === "code" ? { left: answer.left, of: answer.cards.join(""), running: true } : null, name;
    if (!time) { clock = null; return; }
    name = [answer.id, time.of, time.running, time.break].join("|");
    if (clock && clock.name === name && Math.abs(left() - time.left) < 1200) return;
    clock = { name: name, left: time.left, at: now(), running: time.running };
  }
  function left() { return clock ? Math.max(0, clock.left - (clock.running ? now() - clock.at : 0)) : 0; }

  /** Once a second, as the figure changes. */
  function tick() {
    var ms = left(), secs = Math.ceil(ms / 1000);
    setTimeout(tick, clock && clock.running && ms > 0 ? ms % 1000 + 10 : 1000);
    sign.style.opacity = failing && now() - failing > 20000 && !asleep ? 1 : 0;
    // A moment that's never finished means something went wrong in it.
    if (playing && now() - playing.since > 20000) return startAgain();
    if (playing) { if (playing.tick) playing.tick(); }
    else if (clock && !asleep) draw();
    // Time's up.
    if (!playing && memory.now && memory.now.show === "game" && !memory.now.counting && !secs && lastSecs > 0 && lastSecs < 5) screen.blink(3);
    lastSecs = memory.now && memory.now.show === "game" ? secs : -1;
  }

  // ---- What's on -----------------------------------------------------------------------------------------------------

  function draw() { tv.show(screen, memory.now, left(), { asleep: asleep }); }
  /** For a moment to ask while it's playing. */
  function live() {
    var show = memory.now || onScreen, then = queue[0];
    return { show: show, left: left(), more: !!then && (then.play === "out" || then.play === "left") && changes.holds(then, show) };
  }

  /** The next big moment, or just how things are. One that's waited too long, or isn't true any more, is old news. */
  function carryOn() {
    var m = null;
    while (queue.length && !m && memory.now) {
      m = queue.shift();
      if (!changes.holds(m, memory.now) || (m.play !== "winner" && now() - m.at > 12000)) m = null;
    }
    if (m) {
      var mine = playing = { since: now() };
      mine.tick = moments.play(screen, m, live, function () { if (playing === mine) { playing = null; carryOn(); } });
      return;
    }
    if (memory.now) draw();
    if (newer) reload();
  }

  /** There's a new version of this page. Look that it's really there first, or the TV could end up with nothing at all. */
  function reload() {
    var version = newer, page = new XMLHttpRequest();
    // Kept in the window's name, which outlives a reload even where nothing else does. Never twice for the same one.
    if (window.name === "poker-tv " + version || now() - lookedAt < 60000) return;
    lookedAt = now();
    page.open("GET", "/tv", true);
    page.onload = function () {
      if (page.status !== 200 || page.responseText.indexOf('data-v="' + version + '"') < 0 || playing || queue.length) return;
      window.name = "poker-tv " + version;
      location.reload();
    };
    page.send();
  }

  /** Something broke. Clear the table and lay it again. */
  function startAgain() {
    playing = null;
    queue = [];
    layTable();
    screen.on = true;
    if (memory.now) draw();
  }

  // ---- Asleep and awake ----------------------------------------------------------------------------------------------

  function sleep() {
    asleep = true;
    clearTimeout(next);
    clock = null;
    draw();
    letGo();
  }

  var stay = null, IDLE = 7200000; // two hours
  /** Nobody's there, so let the TV do whatever it does when it's left alone. */
  function letGo() {
    video.pause();
    if (stay) stay.release();
  }
  /** A TV's screensaver starts after a few minutes without a button. Two ways to stop it, as not every TV knows both. */
  function stayAwake() {
    if (asleep || document.hidden) return;
    // No game for two hours, and none tonight. It still asks, so a new game wakes it up again.
    if (now() - lastOn > IDLE) return letGo();
    var started = video.paused && video.play();
    if (started && started.then) started.then(null, function () { /* it'll be tried again */ });
    if (stay || !navigator.wakeLock) return;
    navigator.wakeLock.request("screen").then(function (lock) {
      stay = lock;
      lock.addEventListener("release", function () { stay = null; });
    }, function () { /* the video's still playing */ });
  }

  var pressed = false, BACK = [8, 27, 461, 10009];
  /** A button on the remote, a click or a touch. */
  function press(e) {
    if (e.type === "keydown" && BACK.indexOf(e.keyCode) >= 0) return;
    // After the first time only OK does it, so that the arrows don't get in the way of someone leaving.
    if (!pressed || e.type !== "keydown" || e.keyCode === 13) fullScreen();
    pressed = true;
    lastOn = now();
    if (asleep) { asleep = false; hands = 0; memory = changes.start(); askIn(0); }
    stayAwake();
  }
  function fullScreen() {
    var page = document.documentElement, go = page.requestFullscreen || page.webkitRequestFullscreen || page.webkitRequestFullScreen, asked;
    if (!go || document.fullscreenElement || document.webkitFullscreenElement || document.webkitIsFullScreen) return;
    try { asked = go.call(page); } catch (e) { return; }
    if (asked && asked.then) asked.then(null, function () { /* not allowed here: carry on as we are */ });
  }

  function seen() {
    if (document.hidden) return;
    stayAwake();
    if (!asking) askIn(0);
  }

  // ---- The page ------------------------------------------------------------------------------------------------------

  // Against screen burn, the whole picture shifts a few pixels every few minutes. It's drawn a touch bigger than the
  // screen, so an edge never shows.
  var SHIFTS = [[0, 0], [5, 2], [7, -2], [3, -4], [-3, -3], [-7, 0], [-5, 3], [-1, 4]], shift = 0;
  function fit(ms) {
    var w = window.innerWidth || 1920, h = window.innerHeight || 1080, k = Math.min(w / tv.W, h / tv.H), s = frame.style;
    var x = (SHIFTS[shift % SHIFTS.length][0] - 7.7) * k, y = (SHIFTS[shift % SHIFTS.length][1] - 4.3) * k;
    s.width = Math.ceil(tv.W * k) + "px"; s.height = Math.ceil(tv.H * k) + "px";
    s.left = Math.floor((w - tv.W * k) / 2) + "px"; s.top = Math.floor((h - tv.H * k) / 2) + "px";
    tv.move(stage, "translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px) scale(" + (k * 1.008).toFixed(5) + ")", null, ms || 0, "io");
  }

  function layTable() {
    if (stage.board) tv.drop(stage.board);
    stage.board = tv.add(stage, tv.LAYER + "opacity:" + (stage.board ? 1 : 0));
    screen = tv.screen(stage.board, true);
  }

  function start() {
    tv.dress();
    frame = tv.add(document.body, "position:absolute;overflow:hidden");
    frame.className = "ptv";
    stage = tv.add(frame, tv.LAYER + "-webkit-transform-origin:0 0;transform-origin:0 0");
    // Tiny, black and silent, but it covers the whole screen, right at the back: a browser only stays awake for a video
    // it thinks somebody's watching.
    video = document.createElement("video");
    video.muted = video.loop = true;
    ["muted", "loop", "autoplay", "playsinline", "webkit-playsinline"].forEach(function (name) { video.setAttribute(name, ""); });
    video.style.cssText = tv.LAYER + "object-fit:fill";
    video.innerHTML = '<source src="' + tv.art("awake.webm") + '" type="video/webm"><source src="' + tv.art("awake.mp4") + '" type="video/mp4">';
    stage.appendChild(video);
    layTable();
    sign = tv.add(stage, tv.box(96, 18, 400, 50, "z-index:9;opacity:0;font-size:32px;line-height:50px;font-weight:700;color:" + tv.AMBER + ";" +
      "-webkit-transition:opacity .6s;transition:opacity .6s"), "No signal");
    fit();

    window.addEventListener("resize", function () { fit(); });
    ["keydown", "click", "touchend"].forEach(function (name) { document.addEventListener(name, press); });
    document.addEventListener("visibilitychange", function () {
      // Somebody's just switched it back on.
      if (!document.hidden) lastOn = now();
      seen();
    });
    window.addEventListener("pageshow", function (e) { if (e.persisted) seen(); });
    window.addEventListener("online", seen);
    window.onerror = function () { if (now() - brokeAt > 30000) { brokeAt = now(); setTimeout(startAgain, 0); } };

    setInterval(function () {
      stayAwake();
      // In case something's tripped it up, and it never asked when it was meant to.
      if (now() - due > 20000) ask();
    }, 30000);
    setInterval(function () { if (!playing) { shift++; fit(3000); } }, 200000);
    key = kept();
    window.PokerTVOn = true;
    tick();
    ask();
    stayAwake();
  }

  start();
})();
