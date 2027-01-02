/* Share to TV, the drawing. "Inside the vault", the same as the TV link (src/components/TvBoard.tsx): four glowing tubes for
 * the time, a plate under them for the words, and everybody's faces down the side.
 *
 * Old-style script on purpose. A TV's browser can be ten years old, so no arrow functions, no let, no fetch
 * (src/lib/tv-art.test.ts checks). Two things use it:
 *   tv.js                      the TV itself, where things move into place
 *   PokerTV.still(el, show)    the host's phone, for its little picture of the TV
 *
 * Everything is placed on a 1920 x 1080 board, which is then scaled to fit. Each layer is built once and kept. After that
 * only what's changed is touched, and things move with transform and opacity alone, because a TV is slow at the rest. */
(function () {
  "use strict";

  // ---- The board -----------------------------------------------------------------------------------------------------

  var W = 1920, H = 1080;
  var ASIDE = -343; // how far the clock moves over to make room for the faces
  var MID = 960 + ASIDE; // the middle of the clock once it has
  var SIDE = 1231, SIDE_END = 1869; // the faces' side of the screen

  var BLACK = "#070909", PANEL = "#15171a", CREAM = "#fbf2e0", SOFT = "#c9c4b8", BRASS = "#e8c98f", GREEN = "#7dff62", RED = "#ff6f61", AMBER = "#ff9f2e";

  // ---- Small helpers -------------------------------------------------------------------------------------------------

  // The pictures and fonts come at the same version as this file, so a new release never mixes old with new.
  var me = document.currentScript, version = me && me.src ? (me.src.match(/\?.*$/) || [""])[0] : "";
  function art(name) { return "/tv-art/" + name + version; }
  /** Pictures the rest of the site uses too. */
  function vault(name) { return "/vault/" + name + version; }

  /** Names come from people, so they never go in the page raw. */
  function safe(text) {
    return String(text === null || text === undefined ? "" : text)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function box(x, y, w, h, css) {
    return "position:absolute;left:" + x + "px;top:" + y + "px;width:" + w + "px;height:" + h + "px;" + (css || "");
  }
  var LAYER = box(0, 0, W, H);
  function div(css, html) { return '<div style="' + css + '">' + (html || "") + "</div>"; }
  function turned(to) { return "-webkit-transform:" + to + ";transform:" + to + ";"; }
  function shade(angle, old, stops) {
    return "background:-webkit-linear-gradient(" + old + "," + stops + ");background:linear-gradient(" + angle + "," + stops + ");";
  }
  function add(parent, css, html) {
    var el = document.createElement("div");
    el.style.cssText = css || "";
    if (html) el.innerHTML = html;
    parent.appendChild(el);
    return el;
  }
  function drop(el) { if (el && el.parentNode) el.parentNode.removeChild(el); }
  // "pop" goes a touch too far and settles back. "shut" and "open" are the two halves
  // of a card turning over.
  var EASE = {
    io: "cubic-bezier(.65,0,.35,1)", out: "cubic-bezier(.33,1,.67,1)", pop: "cubic-bezier(.333,1.417,.667,1)",
    shut: "cubic-bezier(.6,0,.76,-.13)", open: "cubic-bezier(.24,1.13,.4,.99)", even: "linear"
  };
  // The oldest browsers only know these by their first names.
  var styles = document.documentElement.style, MOVES = "transform" in styles ? "transform" : "-webkit-transform";
  /** Move and fade something. No time = at once. */
  function set(el, to, alpha, ms, ease, wait) {
    var s = el.style, how = " " + ms + "ms " + EASE[ease || "io"] + " " + (wait || 0) + "ms";
    s.webkitTransition = s.transition = ms ? MOVES + how + ",opacity" + how : "none";
    if (to !== null) s.webkitTransform = s.transform = to;
    if (alpha !== null) s.opacity = alpha;
  }
  /** Makes the browser take in where things start, so that they move from there. */
  function takeIn(el) { return el.offsetWidth; }
  function round(n) { return Math.round(n); }

  // ---- Letters -------------------------------------------------------------------------------------------------------

  // How wide each letter is, space to ~, in thousandths of its size. Measuring this way works before the letters have
  // loaded, and doesn't make the browser stop and lay the page out.
  var BOLD = [253, 330, 474, 726, 538, 877, 736, 273, 355, 355, 450, 540, 299, 373, 299, 409, 663, 395, 612, 608, 650, 625,
    664, 572, 681, 664, 299, 299, 541, 540, 541, 516, 940, 690, 670, 570, 678, 606, 569, 667, 713, 317, 406, 684, 536, 900,
    717, 703, 643, 703, 672, 616, 587, 690, 663, 988, 687, 637, 614, 381, 409, 381, 435, 388, 247, 566, 585, 463, 585, 557,
    422, 585, 591, 286, 286, 573, 286, 870, 591, 573, 585, 585, 410, 500, 407, 591, 550, 843, 568, 591, 526, 365, 297, 365, 497];
  /** How wide some words are, in letter sizes. */
  function wide(text) {
    var i, c, sum = 0;
    for (i = 0; i < text.length; i++) {
      c = text.charCodeAt(i);
      sum += (c >= 32 && c < 127 ? BOLD[c - 32] : c === 0x2019 ? 291 : c === 163 ? 604 : 760) / 1000;
    }
    return Math.max(0.1, sum);
  }
  /** The biggest size, up to `most`, that fits in `room`. */
  function fit(text, most, room) { return Math.floor(Math.min(most, room / wide(text))); }
  /** A weight, a size, and how tall the line is. */
  function type(weight, size, tall) { return "font-weight:" + weight + ";font-size:" + size + "px;line-height:" + tall + "px;"; }
  var LINE = "white-space:nowrap;", MIDDLE = "text-align:center;" + LINE;

  // ---- The light under the clock -------------------------------------------------------------------------------------

  // It burns down as the level goes, in the colour of the table.
  var LIGHT = {
    green: "125,255,98", blue: "90,160,255", red: "255,90,110", purple: "180,130,255", black: "226,185,92", pink: "255,130,190",
    halloween: "255,138,31", birthday: "120,190,255", out: "255,111,97", held: "201,196,184"
  };
  var LONG = 1076;
  function glow(part, colour) {
    return div(box(0, 26, LONG, 9, "border-radius:9px;background:rgba(89,99,107,0.4)")) + (part > 0.002 ? div(box(0, 26, round(LONG * part), 9,
      "border-radius:9px;background:rgb(" + LIGHT[colour] + ")" + (colour === "held" ? "" : ";box-shadow:0 0 18px rgb(" + LIGHT[colour] + ")"))) : "");
  }
  // At Christmas it's fairy lights, and they go out one by one.
  var BULBS = ["255,60,60", "70,230,90", "255,200,70", "90,170,255", "255,120,220"], STRING = 24;
  function fairy(lit) {
    var s = "", i, x, c, on;
    for (i = 0; i < STRING; i++) {
      x = (14 + i * (LONG - 28) / (STRING - 1)).toFixed(1); c = BULBS[i % 5]; on = i < lit;
      if (on) s += '<circle cx="' + x + '" cy="32" r="26" fill="rgba(' + c + ',0.16)"/><circle cx="' + x + '" cy="32" r="17" fill="rgba(' + c + ',0.28)"/>';
      s += '<ellipse cx="' + x + '" cy="32" rx="8" ry="11" fill="' + (on ? "rgb(" + c + ")" : "#1d2420") + '"/>';
    }
    return '<svg width="' + LONG + '" height="60" viewBox="0 0 ' + LONG + ' 60"><path d="M0 22H' + LONG + '" stroke="#2c3a30" stroke-width="4"/>' + s + "</svg>";
  }

  // ---- Cards and faces -----------------------------------------------------------------------------------------------

  var SPADE = "M50 4C36 26 8 40 8 64c0 14 10 24 23 24 6 0 11-2 15-6-1 11-6 19-14 25h36c-8-6-13-14-14-25 4 4 9 6 15 6 13 0 23-10 23-24C92 40 64 26 50 4z";
  var INK = "#111418", STOCK = "background-color:#fbf2e0;" + shade("160deg", "290deg", "#fffaf0,#fbf2e0 45%,#e6dbc4");
  function spade(x, y, w, colour) {
    return '<svg viewBox="0 0 100 110" style="' + box(x, y, w, round(w * 1.1)) + '"><path d="' + SPADE + '" fill="' + colour + '"/></svg>';
  }
  /** The sign on the door: a spade in a ring. */
  function logo(x, y, w) {
    return '<svg viewBox="0 0 100 100" style="' + box(x, y, w, w) + '" fill="none" stroke="' + GREEN + '" stroke-width="5"><circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="28"/>' +
      '<path d="M50 6v11M50 83v11M6 50h11M83 50h11M19 19l8 8M73 73l8 8M81 19l-8 8M27 73l-8 8"/><g transform="translate(34 32) scale(0.32)"><path d="' + SPADE + '" fill="' + GREEN + '" stroke="none"/></g></svg>';
  }

  /** What's at the top of somebody's photo: what they've put in, or how they left. */
  function tagOf(p) { return p.is === "out" ? "Out" : p.is === "left" ? (p.took ? "Took " + p.took : "Left") : p.money || ""; }

  // ---- The screen ----------------------------------------------------------------------------------------------------

  /** One screen. `glide` is on for the TV: things move into place, each on a layer of its own that the TV's graphics chip moves. */
  function screen(root, glide) {
    function layer(order, css) { return add(root, LAYER + "z-index:" + order + ";" + (css || "")); }
    root.style.background = BLACK;
    var clockLayer = layer(1), sideLayer = layer(2), faceLayer = layer(3), frontLayer = layer(5);
    var rooms = {}, cloth = "", cards = {}, hidden = "", front = null, back = "neon", light = "", factsNow = "", said = {}, at_ = null;

    function later(ms, job) { if (glide && ms) setTimeout(job, ms); else job(); }
    function at(x, y) {
      var to = x.toFixed(1) + "px," + y.toFixed(1) + "px";
      return glide ? "translate3d(" + to + ",0)" : "translate(" + to + ")";
    }
    function move(el, to, alpha, ms, ease, wait) { set(el, to, alpha, glide ? ms : 0, ease, wait); }
    function fadeIn(el, ms, wait) { if (glide) { set(el, null, 0); takeIn(el); set(el, null, 1, ms, "out", wait); } else set(el, null, 1); }
    function fadeOut(el, ms) { move(el, null, 0, ms, "io"); later(ms + 60, function () { drop(el); }); }
    function picture(src, w, tall, css) { return '<img alt="" decoding="sync" src="' + src + '" style="width:' + w + "px;height:" + tall + "px;" + (css || "") + '">'; }

    // -- The clock --

    var room = add(clockLayer, LAYER), tubeBox = add(clockLayer, box(422, 184, LONG, 510)), veil = add(clockLayer, box(380, 150, 1160, 575, "opacity:0;background:rgba(7,9,9,0.78)"));
    // The picture fades away at the sides, so that the faces have plain black behind them.
    var edges = add(clockLayer, LAYER, div(box(0, 0, 155, H, "background:" + BLACK)) + div(box(154, 0, 231, H, shade("90deg", "left", "#070909,rgba(7,9,9,0)"))) +
      div(box(1421, 0, 270, H, shade("90deg", "left", "rgba(7,9,9,0),#070909"))) + div(box(1690, 0, 600, H, "background:" + BLACK)));
    var words = {
      level: add(clockLayer, box(322, 44, LONG + 200, 104, MIDDLE)), giant: add(clockLayer, box(422, 184, LONG, 510, MIDDLE)),
      big: add(clockLayer, box(449, 744, 1022, 132, MIDDLE)), small: add(clockLayer, box(449, 872, 1022, 62, MIDDLE))
    };
    var stripBox = add(clockLayer, box(422, 960, LONG, 60));
    var places = [[0, 263], [263, 275], [538, 275], [813, 263]], tubes = places.map(function (p, i) {
      return { el: add(tubeBox, box(p[0], 0, p[1], 510, "overflow:hidden")), place: i, w: p[1], all: {}, on: "" };
    }), lit = null;

    /** One figure in one tube. Every number has a picture for each of the four places. "5-held" is a 5 turned right down. */
    function figure(tube, n) {
      if (!tube.all[n]) tube.all[n] = add(tube.el, box(0, 0, tube.w, 510, "opacity:0"), picture(art("tube" + n + "-" + tube.place + ".webp"), tube.w, 510));
      return tube.all[n];
    }
    /** Light the tubes with four figures, or put them out with none. `held` dims them. */
    function time(text, held) {
      var was = lit;
      lit = !!text;
      if (lit) tubes.forEach(function (tube, i) {
        var n = text.charAt(i) + (held ? "-held" : ""), old = tube.on;
        if (old === n) return;
        figure(tube, n).style.opacity = 1;
        if (old !== "") tube.all[old].style.opacity = 0;
        tube.on = n;
      });
      if (lit === was) return;
      if (!lit) move(tubeBox, null, 0, 400, "io");
      else if (glide) flicker(tubeBox, [0.5, 0.1, 0.75, 0.25, 1]);
      else set(tubeBox, null, 1);
    }
    function flicker(el, list) { list.forEach(function (alpha, i) { later(1 + i * 85, function () { set(el, null, alpha); }); }); }
    /** Every figure fetched and unpacked before it's needed, so that none of them is a second late. */
    function warm() { tubes.forEach(function (tube) { for (var n = 0; n < 10; n++) { figure(tube, n); figure(tube, n + "-held"); } }); }

    /** Choose the table and the card backs. */
    function lay(look) {
      back = look.cards;
      if (cloth === look.cloth) return;
      var old = rooms.now;
      cloth = look.cloth;
      rooms.now = add(room, LAYER, picture(art("table-" + cloth + ".webp"), W, H));
      if (old) { fadeIn(rooms.now, 600); later(700, function () { drop(old); }); }
    }
    /** Where the clock stands: over to the side, or in the middle with nothing beside it. `alpha` 0 puts it away. */
    function stand(aside, alpha, ms) {
      var sign = aside + "|" + alpha;
      if (sign === at_) return;
      move(clockLayer, at(aside ? ASIDE : 0, 0), alpha, at_ === null ? 0 : ms || 700);
      move(edges, null, aside ? 1 : 0, at_ === null ? 0 : ms || 700);
      at_ = sign;
    }
    /** Darken the clock, so that what's in front of it stands out. */
    function dim(on) { move(veil, null, on ? 1 : 0, 300, "io"); }

    /** Put words up: { level, mark, tone, big, small, giant }. With the same `key` as last time they just change; a new one fades in. */
    function say(key, w) {
      var html = { level: "", giant: "", big: "", small: "" }, k, size, tall, lines = w.giant || [], fresh = said.key !== key;
      size = fit(w.level + (w.mark ? "   " + w.mark : ""), 82, LONG); // one size for both halves
      html.level = div(type(700, size, 104) + "color:" + CREAM, safe(w.level) + (w.mark ? '<span style="padding-left:' + round(size * 0.6) + "px;color:" + (w.tone || AMBER) + '">' + safe(w.mark) + "</span>" : ""));
      if (w.big) { size = fit(w.big, 110, 980); html.big = div(type(700, size, 132) + "color:" + CREAM, safe(w.big)); }
      if (w.small) { size = fit(w.small, 45, 980); html.small = div(type(600, size, 62) + "color:" + BRASS, safe(w.small)); }
      if (lines.length) {
        size = lines.reduce(function (least, text) { return fit(text, least, LONG - 20); }, lines.length > 1 ? 200 : 290);
        tall = round(size * 1.08);
        html.giant = div("height:" + round((510 - tall * lines.length) / 2) + "px") + lines.map(function (text) { return div(type(700, size, tall) + "color:" + (w.ink || CREAM), safe(text)); }).join("");
      }
      for (k in html) if (said[k] !== html[k]) {
        words[k].innerHTML = said[k] = html[k];
        if (fresh && html[k]) fadeIn(words[k], 320, k === "giant" ? 380 : 120); // once the tubes are out
      }
      said.key = key;
    }
    /** The strip of light under the clock. */
    function shine(part, colour) {
      var html = colour === "christmas" ? fairy(Math.ceil(part * STRING)) : glow(part, colour);
      if (html !== light) stripBox.innerHTML = light = html;
    }
    /** On and off a few times, then on. */
    function blink(times) { if (glide) { beat(stripBox, times * 2); beat(tubeBox, times * 2); } }
    function beat(el, left) {
      el.style.opacity = left % 2 || !left ? 1 : 0.12;
      if (left) later(left % 2 ? 230 : 190, function () { beat(el, left - 1); });
    }

    // -- Beside it --

    /** One or two figures over the faces: [["6 of 8", "still in"], ["£325", "in the pot", BRASS]]. */
    function facts(list) {
      var html = list.map(function (f, i) {
        var size = fit(f[0], 86, 276), across = Math.ceil(Math.max(wide(f[0]) * size, wide(f[1]) * 36)) + 4;
        return div(box(i ? SIDE_END - across : SIDE, 46, across, 150, LINE), div(type(700, size, 92) + "color:" + (f[2] || CREAM), safe(f[0])) + div(type(600, 36, 44) + "color:" + SOFT, safe(f[1])));
      }).join("");
      if (html !== factsNow) sideLayer.innerHTML = factsNow = html;
    }

    /** One face: their photo, their name, and a tag in the corner. */
    function tile(parent, p, w, h) {
      var least = Math.min(w, h), corner = round(Math.max(8, least * 0.05)), c = { p: p, w: w, h: h };
      c.el = add(parent, box(0, 0, w, h, "opacity:0;border-radius:" + corner + "px;background:" + PANEL +
        ";box-shadow:" + (p.star ? "0 0 0 6px #ffcf52,0 0 34px rgba(255,207,82,0.5)" : "0 0 0 2px rgba(89,99,107,0.55)")));
      c.photo = add(c.el, box(0, 0, w, h, "overflow:hidden;border-radius:" + corner + "px"), face(p, w, h));
      add(c.el, box(0, round(h * 0.5), w, h - round(h * 0.5), "border-radius:0 0 " + corner + "px " + corner + "px;" + shade("180deg", "top", "rgba(7,9,9,0),rgba(7,9,9,0.94)")));
      c.name = add(c.el); c.tag = add(c.el);
      watchPhoto(c);
      tell(c, p, true);
      return c;
    }
    function face(p, w, h) {
      if (p.photo) return picture(safe(p.photo), w, h, "object-fit:cover;object-position:50% 20%");
      // Out of the way of the tag in the corner, if they'll have one.
      var tagged = !!tagOf(p), size = round(Math.min(w, h) * (tagged ? 0.46 : 0.56));
      return div(box(0, round(h * (tagged ? 0.47 : 0.42) - size * 0.55), tagged ? round(w * 0.66) : w, round(size * 1.1), MIDDLE + type(700, size, round(size * 1.1)) + "color:" + BRASS), safe(String(p.name || "?").charAt(0).toUpperCase()));
    }
    /** Their name and tag, as they are now. Somebody who's gone goes dark, and it says so. */
    function tell(c, p, first) {
      var gone = p.is === "out" || p.is === "left", tag = tagOf(p), sign = gone + "|" + tag + "|" + p.name, least = Math.min(c.w, c.h), size, pad = round(Math.max(10, least * 0.06));
      c.p = p;
      if (c.says === sign) return;
      c.says = sign;
      size = fit(p.name, Math.max(30, Math.min(64, least * 0.17)), c.w - pad * 2);
      c.name.style.cssText = box(pad, c.h - pad - round(size * 1.15), c.w - pad * 2, round(size * 1.2), LINE + type(700, size, round(size * 1.2)) + "color:" + (gone ? SOFT : CREAM));
      c.name.innerHTML = safe(p.name);
      size = fit(tag, Math.max(28, Math.min(84, least * 0.15)), c.w - pad * 2 - 24);
      c.tag.style.cssText = box(0, pad, c.w - pad, round(size * 1.35), "text-align:right;" + LINE);
      c.tag.innerHTML = tag ? '<span style="display:inline-block;padding:0 ' + round(size * 0.38) + "px;border-radius:" + round(size * 0.28) + "px;background:rgba(7,9,9,0.84);" +
        type(700, size, round(size * 1.35)) + "color:" + (p.is === "out" ? RED : BRASS) + '">' + safe(tag) + "</span>" : "";
      move(c.photo, null, !gone ? 1 : c.w > 400 ? 0.5 : 0.28, first ? 0 : 500, "io"); // brighter while it's the big one
    }

    /** How to share out the space: as big as they'll go, in rows. */
    function spread(n) {
      var TOP = 222, ROOM = 808, GAP = 18, best = null, cols, rows, w, h, score;
      for (cols = 1; cols < 7; cols++) {
        rows = Math.ceil(n / cols);
        w = Math.floor((SIDE_END - SIDE - (cols - 1) * GAP) / cols);
        h = Math.floor(Math.min((ROOM - (rows - 1) * GAP) / rows, w * 1.16));
        score = Math.min(w, h) - Math.max(0, w - h) * 0.1; // nearly square, or it cuts the tops off heads
        if (!best || score > best.score) best = { cols: cols, w: w, h: h, score: score };
      }
      // One or two people would be enormous.
      if (n < 3) { best = { cols: 2, w: 310, h: 360 }; }
      best.spot = function (i) { return { x: SIDE + i % best.cols * (best.w + GAP) + best.w / 2, y: TOP + Math.floor(i / best.cols) * (best.h + GAP) + best.h / 2 }; };
      return best;
    }
    /** Everybody, in the order they're sitting. They keep their places when somebody goes out. */
    function people(list, wait) {
      var plan = spread(list.length), now = {}, fresh = 0;
      list.forEach(function (p, i) {
        var key = "p" + p.name, c, to = plan.spot(i), sign, moved;
        while (now[key]) key += "+";
        c = cards[key]; sign = [p.photo, !!p.star, plan.w, plan.h].join("|");
        if (c && c.sign !== sign) { fadeOut(c.el, 250); c = null; }
        if (!c) {
          c = tile(faceLayer, p, plan.w, plan.h);
          c.sign = sign; c.alpha = 0; c.wait = (wait || 0) + 45 * fresh++;
        }
        tell(c, p);
        again(c);
        moved = c.x !== to.x || c.y !== to.y;
        if (moved) { set(c.el, c.x === undefined || !glide ? at(to.x - c.w / 2, to.y - c.h / 2) : null, null); if (c.x !== undefined) move(c.el, at(to.x - c.w / 2, to.y - c.h / 2), null, 600); }
        c.x = to.x; c.y = to.y;
        see(c, key === hidden ? 0 : 1);
        now[key] = c;
      });
      for (var key in cards) if (cards[key] !== now[key]) fadeOut(cards[key].el, 300);
      cards = now;
    }
    function see(c, alpha) {
      if (c.alpha === alpha) return;
      c.alpha = alpha;
      if (glide) takeIn(c.el);
      move(c.el, null, alpha, 300, "out", c.wait);
      c.wait = 0;
    }
    /** Somebody's seat, left empty while they're out in front. */
    function seat(key) { return cards[key]; }
    function leave(key) { var k; hidden = key || ""; for (k in cards) see(cards[k], k === hidden ? 0 : 1); }

    /** Put something from the front somewhere: its middle, and how big. */
    function put(c, x, y, size, ms, ease, wait, alpha) {
      move(c.el, at(x - c.w / 2, y - c.h / 2) + " scale(" + size.toFixed(4) + ")", alpha === undefined ? null : alpha, ms, ease, wait);
    }

    // -- In front --

    /** The five cards, the winner, or whoever's going out. One lot at a time: `make` lays them out, and the last lot leaves. */
    function bring(key, make) {
      if (!make || (front && front.key === key)) return front;
      var wait = front ? 350 : 0;
      clear();
      front = { key: key, el: add(frontLayer, LAYER) };
      make(front, wait);
      return front;
    }
    function clear() {
      var old = front;
      front = null;
      if (old) later(old.leave && glide ? old.leave() : 0, function () { fadeOut(old.el, 250); });
    }

    /** A card with a back to it, for when the TV goes to sleep. */
    function playing(parent, w, tall, html) {
      var c = { el: add(parent, box(0, 0, w, tall)), w: w, h: tall };
      c.front = add(c.el, box(0, 0, w, tall, "border-radius:16px;" + STOCK + "box-shadow:0 3px 0 #b9b7ab,0 22px 44px rgba(0,0,0,0.7)"), html);
      return c;
    }
    /** Turn a card face down: it closes to a line, and opens out as the other side. */
    function turn(c, ms, wait) {
      if (c.back) return;
      c.back = add(c.el, box(0, 0, c.w, c.h, "overflow:hidden;border-radius:16px;box-shadow:0 22px 44px rgba(0,0,0,0.7)"), picture(art("back-" + back + ".svg"), c.w, c.h));
      set(c.back, "scaleX(0.001)", null);
      if (glide) takeIn(c.el);
      move(c.front, "scaleX(0.001)", null, ms / 2, "shut", wait);
      move(c.back, "scaleX(1)", null, ms / 2, "open", ms / 2 + (wait || 0));
      // Squeezed shut isn't quite gone: it would leave a hairline down the middle of the other side.
      later(ms / 2 + (wait || 0), function () { c.front.style.visibility = "hidden"; });
    }

    // A photo that won't load becomes their initial. It's tried again now and then, in case that was only the wifi.
    function again(c) {
      if (!c.retry || c.retry > +new Date()) return;
      var img = new Image();
      c.retry = +new Date() + 300000;
      img.onload = function () { c.retry = 0; c.photo.innerHTML = face(c.p, c.w, c.h); };
      img.src = c.p.photo;
    }
    function watchPhoto(c) {
      var img = c.photo.getElementsByTagName("img")[0];
      if (img) img.onerror = function () { c.photo.innerHTML = face({ name: c.p.name, is: c.p.is, money: c.p.money }, c.w, c.h); c.retry = +new Date() + 300000; };
    }

    return {
      glide: glide, lay: lay, stand: stand, dim: dim, time: time, warm: warm, say: say, shine: shine, blink: blink, facts: facts, people: people, seat: seat,
      leave: leave, tile: tile, tell: tell, put: put, bring: bring, clear: clear, playing: playing, turn: turn, move: move, fadeIn: fadeIn, picture: picture
    };
  }

  // ---- How each thing looks ------------------------------------------------------------------------------------------

  function two(n) { return (n < 10 ? "0" : "") + n; }
  function mmss(secs) { return Math.floor(secs / 60) + ":" + two(secs % 60); }
  // shortcut: there are four tubes, so a level over 99 minutes sits at 99 until it's under. Nobody can set one that long today.
  function figures(secs) { return two(Math.min(99, Math.floor(secs / 60))) + two(secs % 60); }
  function stillIn(g) { return g.players.filter(function (p) { return p.is === "in"; }).length; }
  /** Who's still in, what's in the pot, and everybody's faces. */
  function table(s, g, wait) {
    s.facts([[stillIn(g) + " of " + g.players.length, "still in"], [g.pot, g.potIs || "in play", BRASS]]);
    s.people(g.players, wait);
  }

  /** A game, as it stands. `left` is what's on the clock now, in milliseconds. */
  function game(s, g, left, how) {
    var secs = Math.ceil(left / 1000), held = !g.clock.running && secs > 0 && left < g.clock.of, last = g.clock.running && secs > 0 && secs <= 60;
    s.clear();
    s.dim(false);
    s.lay(g.look);
    s.stand(true, 1);
    table(s, g, how && how.wait);
    if (g.counting) {
      // What's on the clock doesn't matter any more.
      s.time("");
      s.shine(1, g.look.cloth);
      return s.say("counting", { level: "Counting up", big: "The winner\u2019s next", small: "once the chips are in" });
    }
    s.time(figures(secs), held);
    s.shine(secs ? Math.min(1, left / g.clock.of) : 1, !secs || last ? "out" : held ? "held" : g.look.cloth);
    s.say("game", {
      level: g.clock.break ? "Break" : "Level " + g.level,
      mark: held ? "Paused" : !secs ? (g.clock.break ? "Time\u2019s up" : "Level over") : last ? "Last minute" : "",
      tone: held ? AMBER : RED,
      big: g.blinds.join(" / "),
      small: g.clock.break ? "after the break" : !g.next ? "the last blinds" : (g.next.indexOf("break") < 0 ? "next " : "then ") + g.next
    });
  }

  /** Between games: when the next one is, and who's in. The tubes show what time it starts. */
  function next(s, n, how) {
    s.clear();
    s.dim(false);
    s.lay(n.look);
    s.stand(n.people.length > 0, 1);
    s.facts(n.people.length ? [[String(n.people.length), "in so far"]] : []);
    s.people(n.people, how && how.wait);
    s.time(n.starts ? n.starts.replace(":", "") : "");
    s.shine(1, n.look.cloth);
    s.say("next" + n.word + n.line, { level: n.label, big: n.word, small: n.line });
  }

  /** Somebody's night: their face over the cup, and what they won. */
  function winner(s, w) {
    s.lay(w.look);
    s.dim(false);
    s.stand(true, 0, 500);
    s.facts([]);
    s.people([]);
    s.bring("winner" + w.id + w.title + w.money, function (f, wait) {
      wait += 450; // once the clock and the faces have gone
      // The picture is 390 x 845 of its own units, and this shows it from 52 down.
      var k = 800 / 390, down = 52, n = w.winners.length, size = n === 1 ? 232 : n < 4 ? 176 : 144, step = Math.min(size + 18, 760 / n), name = n === 1 ? w.winners[0].name : "Shared", letters, top, rows, big, i;
      f.cup = add(f.el, box(50, 0, 800, H, "overflow:hidden;opacity:0"), div(box(0, round(-down * k), 800, round(845 * k)), s.picture(vault("win/cup-lit.webp"), 800, round(845 * k))) +
        div(box(0, 0, 112, H, shade("90deg", "left", "#070909,rgba(7,9,9,0)"))) + div(box(688, 0, 112, H, shade("90deg", "left", "rgba(7,9,9,0),#070909"))) +
        div(box(0, 900, 800, 180, shade("180deg", "top", "rgba(7,9,9,0),#070909"))));
      letters = fit(name, 55, 272);
      add(f.cup, box(236, round((484 - down) * k) - 40, 328, 80, MIDDLE + type(700, letters, 80) + "color:" + BRASS), safe(name));
      f.cards = w.winners.map(function (p, i) { return round_(f.cup, p, size, 400 + (i - (n - 1) / 2) * step, round((128 - down) * k), p.star ? "#ffcf52" : "#b98a45"); });

      rows = wide(w.title) * 74 > 930 ? 2 : 1;
      letters = rows > 1 ? Math.floor(Math.min(84, 930 * 1.75 / wide(w.title))) : fit(w.title, 118, 930);
      big = fit(w.money, 200, 930);
      top = round(540 - (letters * 1.12 * rows + big * 1.1 + 90 + (w.others.length ? 190 : 0)) / 2);
      f.words = add(f.el, box(930, top, 940, 900, "opacity:0"), div(type(700, letters, round(letters * 1.12)) + "color:" + CREAM, safe(w.title)));
      f.money = add(f.words, LINE + type(700, big, round(big * 1.1)) + "opacity:0;color:" + GREEN, safe(w.money));
      add(f.words, type(600, 40, 90) + LINE + "color:" + SOFT, "Everyone\u2019s results are in the app.");
      if (w.others.length) {
        i = Math.min(96, Math.floor(930 / w.others.length) - 14);
        f.rest = add(f.words, "position:relative;height:190px", div(type(600, 34, 74) + LINE + "color:" + SOFT, "Also played"));
        w.others.forEach(function (p, at) { round_(f.rest, p, i, i / 2 + at * (i + 14), 74 + i / 2, "#59636b"); });
      }
      if (s.glide) takeIn(f.el);
      s.move(f.cup, null, 1, 500, "out", wait);
      s.move(f.words, null, 1, 400, "out", wait + 200);
      s.move(f.money, null, 1, 320, "out", wait + 400);
    });

    /** A round photo. */
    function round_(parent, p, size, x, y, ring) {
      var el = add(parent, box(round(x - size / 2), round(y - size / 2), size, size, "overflow:hidden;border-radius:50%;background:" + PANEL + ";box-shadow:0 0 0 " + (size > 120 ? 5 : 3) + "px " + ring));
      var plain = div(MIDDLE + type(700, round(size * 0.55), size) + "color:" + BRASS, safe(String(p.name || "?").charAt(0).toUpperCase())), img;
      el.innerHTML = p.photo ? s.picture(safe(p.photo), size, size, "object-fit:cover;object-position:50% 15%") : plain;
      img = el.getElementsByTagName("img")[0];
      if (img) img.onerror = function () { el.innerHTML = plain; };
      return el;
    }
  }

  var SCAN = "Scan the code with your phone. Or open the app and tap these five cards, in this order.", ASLEEP = "Press OK for five new cards.";
  /** Waiting to be connected: five cards to tap and a code to scan. `how.text` replaces the usual words. */
  function code(s, c, left, how) {
    var asleep = !!(how && how.asleep), text = (how && how.text) || (asleep ? ASLEEP : SCAN), mins = Math.ceil(left / 60000), f;
    s.lay(c.look);
    s.dim(false);
    s.time("");
    s.stand(false, 0);
    s.facts([]);
    s.people([]);
    s.shine(0, c.look.cloth);
    s.say("", { level: "" });
    f = s.bring("code" + c.cards.join(""), function (f, wait) { f.all = []; if (c.cards.length) deal(s, f, c, wait); });
    if (f.text !== text) {
      f.text = text;
      if (f.words) drop(f.words);
      f.words = c.cards.length
        ? add(f.el, box(770, 318, 1060, 130, "opacity:0;" + type(600, 44, 60) + "color:" + SOFT), safe(text))
        : add(f.el, box(260, 300, 1400, 420, "opacity:0;text-align:center"), logo(600, 0, 200) + div(box(0, 250, 1400, 170, type(700, 64, 80) + "color:" + CREAM), safe(text)));
      s.fadeIn(f.words, 350, 200);
    }
    if (f.soon) f.soon.innerHTML = asleep ? "" : mins > 1 ? "New cards in " + mins + " minutes" : "New cards in a minute";
    if (asleep && !f.asleep) {
      f.all.forEach(function (one, i) { s.turn(one, 500, i * 90); });
      if (f.code) s.move(f.code.el, null, 0, 500, "io"); // it's run out, so nobody should scan it
    }
    f.asleep = asleep;
  }
  /** Five from the corner of the screen, and the code from the side. */
  function deal(s, f, c, wait) {
    var i, w = 196, tall = 274, one, blocks = +c.qr.size;
    f.head = add(f.el, LAYER, logo(770, 192, 104) + div(box(898, 176, 930, 130, LINE + type(700, 104, 130) + "color:" + CREAM), "Connect this TV"));
    f.soon = add(f.el, box(770, 840, 1060, 60, LINE + type(600, 38, 60) + "color:" + BRASS));
    for (i = 0; i < 5; i++) {
      one = s.playing(f.el, w, tall, div(box(0, 16, w, 160, MIDDLE + "color:" + INK + ";" + type(700, c.cards[i].length > 1 ? 134 : 158, 160)), safe(c.cards[i])) + spade(66, 186, 64, INK));
      one.x = 770 + i * (w + 20) + w / 2; one.y = 520 + tall / 2;
      f.all.push(one);
    }
    // The blocks are drawn a hair too big, or there are lines between them once it's been scaled.
    one = s.playing(f.el, 540, 670, '<svg viewBox="0 0 ' + blocks + " " + blocks + '" style="' + box(46, 46, 448, 448) + '"><path d="' + safe(c.qr.path) +
      '" fill="#0b0d10" stroke="#0b0d10" stroke-width="0.06"/></svg>' + div(box(0, 520, 540, 120, MIDDLE + "color:" + INK + ";" + type(700, 84, 120)), "Scan me"));
    one.x = 110 + 270; one.y = 205 + 335;
    f.code = one;

    if (s.glide) {
      f.all.forEach(function (one) { s.put(one, 2160, one.y, 1, 0); });
      s.put(f.code, -400, one.y, 1, 0);
      takeIn(f.el);
    }
    f.all.forEach(function (one, i) { s.put(one, one.x, one.y, 1, 420, "out", wait + 350 + i * 140); });
    s.put(f.code, f.code.x, f.code.y, 1, 600, "out", wait + 100);
    f.leave = function () {
      [f.head, f.soon, f.words].forEach(function (el) { s.move(el, null, 0, 250, "io"); });
      f.all.forEach(function (one, i) { s.put(one, one.x + 1400, one.y, 1, 450, "io", 60 + i * 45); });
      s.put(f.code, -500, f.code.y, 1, 450, "io", 60);
      return 560;
    };
  }

  /** Any of them. */
  function show(s, what, left, how) {
    if (what.show === "game") game(s, what, left === undefined ? what.clock.left : left, how);
    if (what.show === "next") next(s, what, how);
    if (what.show === "winner") winner(s, what);
    if (what.show === "code") code(s, what, left === undefined ? what.left : left, how);
  }

  // ---- For a page to use ---------------------------------------------------------------------------------------------

  /** Draws what a TV would show into anything on the page, as wide as it is. Nothing moves, and nothing's asked for. */
  function still(el, what) {
    var frame = add(el, "position:relative;width:100%;height:0;padding-top:56.25%;overflow:hidden;background:#000"), board;
    dress();
    frame.className = "ptv";
    board = add(frame, LAYER + "-webkit-transform-origin:0 0;transform-origin:0 0;" + turned("scale(" + el.clientWidth / W + ")"));
    show(screen(board, false), what);
    while (el.firstChild !== frame) drop(el.firstChild);
  }

  /** The fonts, and what keeps the page around it from leaking in (Tailwind shrinks every picture to fit its box). */
  function dress() {
    if (document.getElementById("ptv-style")) return;
    var el = document.createElement("style"), css;
    function font(name, weight, file) {
      return "@font-face{font-family:'" + name + "';font-style:normal;font-weight:" + weight + ";src:url(" + art(file + ".woff") + ") format('woff')}";
    }
    // The second pair has the letters for names such as Lukasz with its crossed L. Anything missing from the first is looked for there.
    css = font("PokerTV", 600, "saira-600") + font("PokerTV", 700, "saira-700") + font("PokerTV Ext", 600, "saira-600-ext") + font("PokerTV Ext", 700, "saira-700-ext") +
      ".ptv,.ptv *{margin:0;padding:0;box-sizing:border-box;border:0 solid}.ptv img,.ptv svg{display:block;max-width:none;max-height:none}" +
      ".ptv{font:600 16px/1.2 PokerTV,'PokerTV Ext',Arial,sans-serif;letter-spacing:normal;word-spacing:normal;text-align:left;text-transform:none;text-indent:0;" +
      "white-space:normal;color:#fbf2e0;-webkit-user-select:none;user-select:none;-webkit-text-size-adjust:100%}";
    el.id = "ptv-style";
    el.appendChild(document.createTextNode(css));
    document.getElementsByTagName("head")[0].appendChild(el);
  }

  window.PokerTV = {
    still: still, screen: screen, show: show, move: set, dress: dress, art: art, vault: vault, add: add, drop: drop, takeIn: takeIn, box: box, table: table,
    figures: figures, mmss: mmss, MID: MID, BRASS: BRASS, AMBER: AMBER, RED: RED, LAYER: LAYER, W: W, H: H
  };
})();
