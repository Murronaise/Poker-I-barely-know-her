/* Share to TV, the big moments: a new game, someone out, the blinds, the winner. They're held
 * long enough for the table to look up. Old-style script, like the rest.
 *
 *   PokerTVMoments.play(screen, moment, live, done)
 *
 * `live()` says what's really going on while it plays: { show, left, more }, where `more` = someone else is out as well.
 * It answers with a function to call every second.
 *
 * Each moment is a list of steps, [when, what]. A step can answer with what to do every second from then on. */
(function (window) {
  "use strict";

  var tv = window.PokerTV;

  /** Has some pictures, and the letters, ready before anything moves. Never waits more than `most`. */
  function ready(urls, most, then) {
    var waiting = 1, over = false;
    function one() { if (--waiting < 1 && !over) { over = true; then(); } }
    urls.forEach(function (url) {
      if (!url) return;
      var img = new Image();
      waiting++;
      img.onload = img.onerror = one;
      img.src = url;
    });
    ["600 20px PokerTV", "700 20px PokerTV"].forEach(function (font) {
      if (!document.fonts || !document.fonts.load) return;
      waiting++;
      document.fonts.load(font).then(one, one);
    });
    setTimeout(function () { waiting = 1; one(); }, most);
    one();
  }

  /** "Ann’s out", but "James is out". */
  function isOut(name) { return name + (/s$/i.test(name) ? " is out" : "\u2019s out"); }
  /** The game as it is by now. If it's finished in the meantime, what comes next lays the table itself. */
  function backToGame(s, live, how) {
    var now = live();
    if (now.show.show === "game") tv.show(s, now.show, now.left, how);
    return function () { backToGame(s, live); };
  }

  /** Someone's gone. Their photo comes out in front of the clock, goes dark and says so, then goes back to their seat. */
  function gone(s, m, live) {
    var cash = m.play === "left", took = m.who.took, W = 440, H = 530, X = tv.MID, Y = 434, card, from, before = { name: m.who.name, photo: m.who.photo, star: m.who.star, money: m.who.money, is: "in" };

    function left() {
      var last = m.game.players.filter(function (p) { return p.is === "in"; })[0];
      return m.left === 1 ? "Only " + last.name + " left" : m.left + " left";
    }
    function say() {
      var now = live(), them, name = m.who.name;
      // It might be put right while it's up.
      if (cash && now.show.players) {
        them = now.show.players.filter(function (p) { return p.name === name && p.took; })[0];
        if (them) took = them.took;
      }
      s.say("gone" + m.key, { level: tv.mmss(Math.ceil(now.left / 1000)) + " left", big: cash ? name + " cashes out" : isOut(name), small: cash ? "with " + took + ". " + left() : left() });
    }

    return {
      wait: 100,
      steps: [
        [0, function () {
          tv.table(s, m.game);
          from = s.seat(m.key);
          s.dim(true);
          s.shine(1, cash ? m.game.look.cloth : "out");
          s.bring("gone" + m.key, function (f) { card = s.tile(f.el, before, W, H); });
          s.put(card, from.x, from.y, from.w / W, 0, null, 0, 1);
          tv.takeIn(card.el);
          s.leave(m.key);
          s.put(card, X, Y, 1, 550, "pop", 30);
          say();
          return say;
        }],
        [900, function () { s.tell(card, { name: m.who.name, photo: m.who.photo, is: m.play, took: took }); }],
        [4000, function () { s.put(card, from.x, from.y, from.w / W, 600, "io"); }],
        [4600, function () {
          s.leave(null);
          s.clear();
          // Straight on to the next one, so the clock doesn't come back in between and give them away.
          if (live().more) return;
          return backToGame(s, live);
        }],
        [5200, null]
      ]
    };
  }

  /** A new game. */
  function deal(s, m, live) {
    var g = m.game;
    return {
      wait: 150,
      steps: [
        [0, function () {
          s.clear();
          s.lay(g.look);
          s.stand(true, 1);
          s.time("");
          s.dim(true);
          tv.table(s, g, 300);
          s.shine(1, g.look.cloth);
          s.say("deal" + g.id, { level: "New game", giant: ["Shuffle up", "and deal"], big: g.blinds.join(" / "), small: "first blinds, " + g.lasts });
        }],
        [3200, function () { return backToGame(s, live); }],
        [3700, null]
      ]
    };
  }

  /** The blinds go up. */
  function up(s, m, live) {
    var g = m.game;
    return {
      wait: 50,
      steps: [
        [0, function () {
          s.dim(true);
          s.shine(1, g.look.cloth);
          s.blink(3);
          s.say("up" + g.level, { level: "Blinds up", giant: [g.blinds.join(" / ")], ink: tv.BRASS, big: "Level " + g.level, small: g.lasts + (g.next ? ", then " + g.next : ", the last blinds") });
        }],
        [3900, function () { return backToGame(s, live); }],
        [4400, null]
      ]
    };
  }

  /** Somebody's night. This one stays up: nothing changes when it's over. */
  function winner(s, m) { return { wait: 100, steps: [[0, function () { tv.show(s, m.winner, 0); }], [1600, null]] }; }

  /** A host's just tapped the five cards: they're swept away, the clock comes forward and up come the faces. */
  function connected(s, m, live) {
    return {
      wait: 0,
      steps: [
        [0, function () { s.clear(); }],
        [650, function () {
          var now = live();
          tv.show(s, now.show, now.left, { wait: 350 });
          return function () { backToGame(s, live); };
        }],
        [2200, null]
      ]
    };
  }

  var PLAYS = { out: gone, left: gone, deal: deal, up: up, winner: winner, connected: connected };

  /** The pictures a moment is about to need. With no moment, the ones for what's on. */
  function pictures(m, show) {
    var on = m.game || m.winner || show, list = [tv.art("table-" + on.look.cloth + ".webp")], time = on.show === "game" ? tv.figures(Math.ceil(on.clock.left / 1000)) : (on.starts || "").replace(":", "");
    time.split("").forEach(function (n, i) { list.push(tv.art("tube" + n + (on.show === "game" && !on.clock.running ? "-held" : "") + "-" + i + ".webp")); });
    if (on.show === "code") list.push(tv.art("back-" + on.look.cards + ".svg"));
    if (on.show === "winner") list.push(tv.vault("win/cup-lit.webp"));
    return list.concat((m.who ? [m.who] : on.players || on.people || on.winners || []).map(function (p) { return p.photo; }));
  }

  function play(s, m, live, done) {
    var tick = null;
    ready(pictures(m, live().show), 2500, function () {
      var plan = PLAYS[m.play](s, m, live);
      plan.steps.forEach(function (step) {
        setTimeout(function () {
          if (step[1]) { tick = step[1]() || tick; return; }
          tick = null;
          done();
        }, plan.wait + step[0]);
      });
    });
    return function () { if (tick) tick(); };
  }

  /** What a game might need later on, fetched while there's nothing else to do. */
  function forLater(s) { s.warm(); ready([tv.vault("win/cup-lit.webp")], 60000, function () { /* it's only so it's there */ }); }

  window.PokerTVMoments = { play: play, ready: ready, pictures: pictures, forLater: forLater };
})(window);
