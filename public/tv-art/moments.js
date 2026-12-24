/* Share to TV, the big moments: a new game, someone out, the blinds, the winner. The timings are the approved film's, held
 * a little longer so there's time to look up. Old-style script, like the rest.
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
    ["600 20px PokerTV", "900 20px PokerTV", "20px 'PokerTV Ultra'"].forEach(function (font) {
      if (!document.fonts || !document.fonts.load) return;
      waiting++;
      document.fonts.load(font).then(one, one);
    });
    setTimeout(function () { waiting = 1; one(); }, most);
    one();
  }

  /** "ANN’S OUT", but "JAMES IS OUT". */
  function isOut(name) { return name.toUpperCase() + (/s$/i.test(name) ? " IS OUT" : "\u2019S OUT"); }
  /** The game as it is by now. If it's finished in the meantime, what comes next lays the table itself. */
  function backToGame(s, live, how) {
    var now = live();
    if (now.show.show === "game") tv.show(s, now.show, now.left, how);
    return function () { backToGame(s, live); };
  }

  /** Someone's gone. Their card comes forward and gets stamped, then turns over and joins the pile. */
  function gone(s, m, live) {
    var cash = m.play === "left", took = m.who.took, w = 392, card, mark, stamped;
    // See-through over a photo, but not on a plain card, where the spade would show behind the letters.
    var pad = m.who.photo ? "" : "0.94";

    function left() {
      var last = m.game.players.filter(function (p) { return p.is === "in"; })[0];
      return m.left === 1 ? "only " + last.name + " left" : m.left + " left";
    }
    function say() {
      var now = live(), them, name = m.who.name;
      // It might be put right while it's up.
      if (cash && now.show.players) {
        them = now.show.players.filter(function (p) { return p.name === name && p.took; })[0];
        if (them && them.took !== took) { took = mark.textContent = them.took; mark.style.fontSize = tv.stampSize(w, took) + "px"; }
      }
      s.say("gone" + m.key, [tv.mmss(Math.ceil(now.left / 1000)) + " LEFT", "", m.game.blinds.join(" / ")], [
        tv.giant("title", cash ? name.toUpperCase() + " CASHES OUT" : isOut(name), 700, 250),
        tv.under("line", cash ? "with " + took + ". " + left().replace(/^o/, "O") : left(), 930, 76)
      ], 200);
    }

    s.ready(cash ? "black" : "red");
    s.bring("gone" + m.key, function (f) {
      card = s.card(f.el, m.who, tv.loose(w));
      s.backed(card);
      if (cash) stamped = tv.stamp(w, took, "#ffcf52", "rgba(24,14,0," + (pad || 0.62) + ")");
      else stamped = tv.stamp(w, "OUT", "#ff2a40", "rgba(10,2,4," + (pad || 0.55) + ")");
      mark = tv.add(card.front, stamped, cash ? took : "OUT");
      s.move(mark, "rotate(-14deg) scale(2)", 0);
      s.put(card, 960, -700, w, 12);
      f.leave = function () { return 360; };
    });

    return {
      wait: 200,
      steps: [
        [0, function () {
          s.people(m.game.players, s.aside(m.key), { ms: 450 });
          s.room(cash ? "black" : "red", 0.6, 250);
          s.shine(1, cash ? "gold" : "out");
          s.put(card, 960, 38, w, -4, 500, "pop", 50);
          say();
          return say;
        }],
        [700, function () { s.move(mark, "rotate(-14deg) scale(1)", 1, 160, "even"); }],
        [4000, function () { s.turn(card, true, 400); }],
        [4400, function () { s.stand(card, s.landing(), 600, "io"); }],
        [4650, function () {
          if (!live().more) return backToGame(s, live, { land: m.key, landing: 360 });
          // Straight on to the next one, so the clock doesn't flash up in between and give them away.
          s.people(m.game.players, s.aside(null), { land: m.key, landing: 360 });
          s.clear();
        }],
        [5350, null]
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
          s.room(g.look.cloth, 0.7, 500);
          s.people(g.players, s.seats);
          s.shine(1, g.look.cloth, 700);
          s.say("deal" + g.id, [], [tv.giant("one", "SHUFFLE UP", 612, 240), tv.giant("two", "AND DEAL", 826, 240)], 250);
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
          s.room(g.look.cloth, 1, 150);
          s.shine(1, g.look.cloth, 700);
          s.say("up" + g.level, ["BLINDS UP"], [tv.giant("blinds", g.blinds.join(" / "), 620, 330, tv.GOLD), tv.under("lasts", g.lasts, 944, 68, tv.CREAM)]);
        }],
        [500, function () { s.room(g.look.cloth, 0.7, 1200, "io"); }],
        [3400, function () { return backToGame(s, live); }],
        [3900, null]
      ]
    };
  }

  /** Somebody's night. This one stays up: nothing changes when it's over. */
  function winner(s, m) {
    var w = m.winner;
    return {
      wait: 250,
      steps: [
        [0, function () {
          tv.show(s, w, 0, { fill: 700, words: 500 });
          var f = s.bring(), money = s.say("winner" + w.id + w.title + w.money, [], tv.winnerWords(w)).money.el, last = 250 * (f.cards.length - 1);
          f.cards.forEach(function (c) { s.put(c, c.x, -720, c.kind.w, c.lean - 15); });
          f.chips.forEach(function (el) { s.move(el, "translate(0,50px) scale(0.72)", 0); });
          s.move(money, null, 0);
          tv.takeIn(f.el);
          f.cards.forEach(function (c, i) { s.put(c, c.x, c.y, c.kind.w, c.lean, 550, "pop", 450 + i * 250); });
          f.chips.forEach(function (el) { s.move(el, "translate(0,0) scale(1)", 1, 400, "pop", 780 + last); });
          s.move(money, null, 1, 320, "out", 1300 + last);
        }],
        [2600, null]
      ]
    };
  }

  /** A host's just tapped the five cards: the sign buzzes off, they're swept away, and up come the faces. */
  function connected(s, m, live) {
    var steps = [[0, 0.25], [60, 0.95], [140, 0.15], [190, 0.6], [300, 0]].map(function (one) {
      return [one[0], function () { s.flicker("sign", one[1]); }];
    });
    steps.push([200, function () { s.clear(); }]);
    steps.push([850, function () {
      var now = live();
      if (now.show.show === "winner") winner(s, { winner: now.show }).steps[0][1]();
      else tv.show(s, now.show, now.left, { wait: 50, words: 700 });
      return function () { backToGame(s, live); };
    }]);
    steps.push([2600, null]);
    return { wait: 0, steps: steps };
  }

  var PLAYS = { out: gone, left: gone, deal: deal, up: up, winner: winner, connected: connected };

  /** The pictures a moment is about to need. With no moment, the ones for what's on. */
  function pictures(m, show) {
    var look = (m.game || m.winner || show).look, room = show.show === "code" ? "sign" : look.cloth, on = m.game || m.winner || show;
    var list = [tv.art("table-" + look.cloth + ".webp"), tv.art("room-" + room + ".jpg"), tv.art("back-" + look.cards + ".svg")];
    var people = m.who ? [m.who] : on.players || on.people || on.winners;
    if (m.play === "out") list.push(tv.art("room-red.jpg"));
    if (m.play === "left") list.push(tv.art("room-black.jpg"));
    if (m.play === "winner" || show.show === "winner") list.push(tv.art("chips.webp"));
    return list.concat((people || []).map(function (p) { return p.photo; }));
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
  function forLater() { ready(["room-red.jpg", "room-black.jpg", "chips.webp"].map(tv.art), 60000, function () { /* it's only so they're there */ }); }

  window.PokerTVMoments = { play: play, ready: ready, pictures: pictures, forLater: forLater };
})(window);
