/* Share to TV, the drawing: the table, the faces behind the rail, and the words on the cloth.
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
  var DROP = 96; // how far down the screen the table sits

  // The painted table, measured from the picture: where the cloth starts, and the top of the rail.
  function along(x, a, b, c, d, e) { var t = (x - 960) / 960; return DROP + (((a * t + b) * t + c) * t + d) * t + e; }
  function edge(x) { return along(x, 27.272, -0.449, 56.769, -0.195, 408.366); }
  function rail(x) { return along(x, 46.266, -9.305, 31.422, 4.406, 316.689); }
  function slope(x) { return Math.atan((edge(x + 20) - edge(x - 20)) / 40) * 180 / Math.PI; }

  /** A line that follows the edge of the cloth, a bit further down. */
  function arc(from, to, down) {
    var d = "M" + from.toFixed(1) + " " + (edge(from) + down).toFixed(1), x;
    for (x = Math.ceil((from + 1) / 20) * 20; x < to; x += 20) d += "L" + x + " " + (edge(x) + down).toFixed(1);
    return d + "L" + to.toFixed(1) + " " + (edge(to) + down).toFixed(1);
  }

  // ---- Small helpers -------------------------------------------------------------------------------------------------

  // The pictures and fonts come at the same version as this file, so a new release never mixes old with new.
  var me = document.currentScript, version = me && me.src ? (me.src.match(/\?.*$/) || [""])[0] : "";
  function art(name) { return "/tv-art/" + name + version; }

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
  /** A drawing that covers part of the board. `top` and `tall` say which part. */
  function drawing(top, tall, inside) {
    return '<svg width="1960" height="' + tall + '" viewBox="-20 ' + top + " 1960 " + tall +
      '" xmlns:xlink="http://www.w3.org/1999/xlink" style="' + box(-20, top, 1960, tall) + '">' + inside + "</svg>";
  }

  // The same curves as the approved film. "pop" goes a touch too far and settles back. "shut" and "open" are the two halves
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

  // How wide each letter is, space to ~, in thousandths of its size. Measuring this way works before the fonts have
  // loaded, and doesn't make the browser stop and lay the page out.
  var BLACK = [214, 287, 420, 663, 697, 841, 763, 220, 355, 355, 416, 578, 260, 416, 260, 550, 713, 492, 676, 674, 684, 701,
    649, 558, 704, 656, 320, 320, 554, 560, 554, 613, 1000, 771, 718, 755, 730, 634, 614, 764, 727, 320, 647, 721, 595, 940,
    755, 800, 686, 793, 714, 709, 631, 713, 772, 1061, 742, 668, 627, 418, 531, 418, 485, 564, 298, 623, 660, 632, 660, 635,
    481, 660, 631, 306, 379, 685, 343, 915, 631, 648, 660, 660, 455, 603, 480, 629, 657, 869, 693, 619, 613, 420, 314, 420, 523];
  var ULTRA = [221, 272, 405, 626, 683, 833, 734, 212, 339, 339, 419, 574, 248, 417, 248, 536, 703, 470, 665, 662, 670, 686,
    638, 551, 684, 643, 315, 315, 552, 556, 552, 602, 981, 750, 710, 745, 723, 628, 609, 751, 724, 310, 637, 705, 592, 927,
    753, 788, 679, 781, 706, 695, 615, 708, 751, 1038, 715, 650, 610, 404, 516, 404, 473, 563, 288, 609, 647, 615, 647, 620,
    464, 647, 621, 294, 355, 666, 328, 907, 621, 633, 647, 647, 440, 586, 462, 618, 633, 859, 671, 603, 598, 414, 304, 414, 523];
  /** How wide some words are, in letter sizes. `gap` is the letter spacing. */
  function wide(text, font, gap) {
    var i, c, sum = 0;
    for (i = 0; i < text.length; i++) {
      c = text.charCodeAt(i);
      sum += (c >= 32 && c < 127 ? font[c - 32] : c === 0x2019 || c === 183 ? 270 : c === 163 ? 671 : 800) / 1000 + (gap || 0);
    }
    return Math.max(0.1, sum);
  }
  /** The biggest size, up to `most`, that fits in `room`. */
  function fit(text, font, gap, most, room) { return Math.floor(Math.min(most, room / wide(text, font, gap))); }

  var ULTRAS = "font-family:'PokerTV Ultra',PokerTV,Arial,sans-serif;font-weight:400;", BLACKS = "font-weight:900;";
  function ink(plain, stops) {
    return "color:" + plain + ";background-image:-webkit-linear-gradient(top," + stops + ");background-image:linear-gradient(" + stops +
      ");-webkit-background-clip:text;-webkit-text-fill-color:transparent;";
  }
  /** A font, its size, and how tall the line is. */
  function type(font, size, tall) { return font + "font-size:" + size + "px;line-height:" + tall + "px;"; }
  var LINE = "white-space:nowrap;", MIDDLE = "text-align:center;" + LINE;
  var CREAM = "color:#fffaeb;", LIT = ink("#fffaeb", "#ffffff 20%,#e9e2cc 100%"), GOLD = ink("#ffdc7d", "#fff0b8 15%,#ffcf52 100%");

  // ---- Words on the cloth --------------------------------------------------------------------------------------------

  // A piece is some words with a name of their own, so the next time round only the ones that have changed are touched.
  function piece(key, css, text) { return { key: key, css: css, html: safe(text) }; }
  var ROOM = 1620; // how wide words can get before the lean of the table pushes them past the safe edge

  /** One big line across the cloth. */
  function giant(key, text, y, most, colour) {
    var size = fit(text, ULTRA, -0.034, most, ROOM), tall = Math.round(size * 0.95);
    return piece(key, box(0, Math.round(y + (most - size) * 0.475), W, tall, MIDDLE + type(ULTRAS, size, tall) +
      "letter-spacing:" + Math.round(size * -0.034) + "px;" + (colour || LIT)), text);
  }
  /** A smaller line under it. */
  function under(key, text, y, most, colour) {
    var size = fit(text, BLACK, 0, most, ROOM), tall = Math.round(size * 1.25);
    return piece(key, box(0, y, W, tall, MIDDLE + type(BLACKS, size, tall) + "letter-spacing:-1px;" + (colour || GOLD)), text);
  }
  /** One of the blinds, on the right. */
  function blind(key, text, y) {
    var size = fit(text, ULTRA, -0.04, 186, 410);
    return piece(key, box(1300, y, 560, 190, MIDDLE + type(ULTRAS, size, 190) + "letter-spacing:-7px;" + GOLD), text);
  }
  /** The clock, one piece per figure. */
  function clock(text, x, y, size, colour) {
    var list = [], at = x, i, w = Math.round(size * 0.655), tall = Math.round(size * 0.98), gap = Math.round(size * 0.30), dot = Math.round(size * 0.155);
    var figure = MIDDLE + type(ULTRAS, size, tall) + (colour ? "color:" + colour : LIT), round = "border-radius:" + Math.round(dot * 0.12) + "px;background:";
    for (i = 0; i < text.length; i++) {
      if (text.charAt(i) === ":") {
        list.push(piece("dot", box(at + (gap - dot) / 2, y + size * 0.325, dot, dot, round + (colour || "#fbf8ee")), ""));
        list.push(piece("dot2", box(at + (gap - dot) / 2, y + size * 0.685, dot, dot, round + (colour || "#efe9d6")), ""));
        at += gap;
      } else {
        // Counted from the right, so the seconds keep their places when the minutes go from two figures to one.
        list.push(piece("n" + (text.length - i), box(at, y, w, tall, figure), text.charAt(i)));
        at += w;
      }
    }
    return list;
  }

  /** Words printed on the cloth, following the rail like the ones on a casino table. Left, middle and right. */
  var count = 0;
  function printed(words) {
    var id = "ptv-line" + (++count), at = words.length === 1 ? [50] : [15, 50, 85], i;
    var s = '<defs><path id="' + id + '" d="' + arc(60, 1860, 86) + '"/></defs><g fill="rgba(255,250,235,0.80)" text-anchor="middle" ' +
      'font-family="PokerTV,Arial,sans-serif" font-weight="900" font-size="46" letter-spacing="7">';
    for (i = 0; i < words.length; i++) {
      if (words[i]) s += '<text><textPath xlink:href="#' + id + '" href="#' + id + '" startOffset="' + at[i] + '%">' + safe(words[i]) + "</textPath></text>";
    }
    return drawing(520, 200, s + "</g>");
  }

  // ---- The light -----------------------------------------------------------------------------------------------------

  // The one light in the room: a strip under the rail that burns in towards the middle as the time goes.
  var LIGHT = {
    green: "57,255,20", blue: "90,160,255", red: "255,90,110", purple: "180,130,255", black: "226,185,92", pink: "255,130,190",
    halloween: "255,138,31", birthday: "120,190,255", low: "255,190,20", out: "255,40,60", gold: "255,200,70", pale: "255,250,235"
  };
  var LIGHT_TOP = 440, LIGHT_TALL = 220;
  function strip(part, colour) {
    var s = '<path d="' + arc(-20, 1940, 1) + '" stroke="rgba(255,255,255,0.10)" stroke-width="4" fill="none"/>', d, i, glow;
    if (part > 0.004) {
      d = '<path d="' + (part > 0.999 ? arc(-20, 1940, 1) : arc(960 - 960 * part, 960 + 960 * part, 1)) + '" fill="none" stroke-linecap="round" ';
      for (i = 84; i > 8; i -= 5) {
        glow = (0.012 + 0.045 * Math.pow(1 - i / 84, 1.6)).toFixed(3);
        s += d + 'stroke="rgba(' + LIGHT[colour] + "," + glow + ')" stroke-width="' + i + '"/>';
      }
      s += d + 'stroke="rgb(' + LIGHT[colour] + ')" stroke-width="7"/>' + d + 'stroke="rgba(255,255,255,0.75)" stroke-width="2.5"/>';
    }
    return drawing(LIGHT_TOP, LIGHT_TALL, s);
  }
  // At Christmas it's fairy lights, and they go out one by one.
  var BULBS = ["255,60,60", "70,230,90", "255,200,70", "90,170,255", "255,120,220"];
  function bulbs(part) { return Math.floor(part * 20.5); }
  function fairy(part) {
    var id = "ptv-glow" + (++count) + "-", s = "<defs>", i, x, y, on, c;
    for (i = 0; i < 5; i++) {
      c = '<stop stop-color="rgb(' + BULBS[i] + ')" ';
      s += '<radialGradient id="' + id + i + '">' + c + 'offset="0" stop-opacity="0.62"/>' + c + 'offset="0.35" stop-opacity="0.24"/>' +
        c + 'offset="1" stop-opacity="0"/></radialGradient>';
    }
    s += '</defs><path d="' + arc(-20, 1940, 6) + '" stroke="#0c1a10" stroke-width="5" fill="none"/>';
    for (i = 0; i < 41; i++) {
      x = 960 + (i - 20) * 47.5; y = +(edge(x) + 15).toFixed(1); on = Math.abs(i - 20) <= bulbs(part);
      if (on) s += '<circle cx="' + x + '" cy="' + y + '" r="44" fill="url(#' + id + i % 5 + ')"/>';
      s += '<ellipse cx="' + x + '" cy="' + y + '" rx="9" ry="12" fill="' + (on ? "rgb(" + BULBS[i % 5] + ")" : "#1d2420") + '"/>';
      if (on) s += '<ellipse cx="' + (x - 2) + '" cy="' + (y - 3) + '" rx="4" ry="6" fill="rgba(255,255,255,0.85)"/>';
    }
    return drawing(LIGHT_TOP, LIGHT_TALL, s);
  }

  // ---- Cards ---------------------------------------------------------------------------------------------------------

  var SPADE = "M50 4C36 26 8 40 8 64c0 14 10 24 23 24 6 0 11-2 15-6-1 11-6 19-14 25h36c-8-6-13-14-14-25 4 4 9 6 15 6 13 0 23-10 23-24C92 40 64 26 50 4z";
  var INK = "#111418", STOCK = "background-color:#f6f4ea;" + shade("160deg", "290deg", "#ffffff,#f1efe6 45%,#dedcd0");
  var FACE = "background-color:#f6f4ea;" + shade("160deg", "290deg", "#fffef9,#ecebe1");
  var GILT = "background-color:#ffcf52;" + shade("160deg", "290deg", "#fff3c4,#ffcf52 38%,#d99a1f 72%,#ffe28a");
  function spade(x, y, w) {
    return '<svg viewBox="0 0 100 110" style="' + box(x, y, w, round(w * 1.1)) + '"><path d="' + SPADE + '" fill="' + INK + '"/></svg>';
  }

  // A face on the rail is drawn once, at its biggest, and shrunk from there. `show` is how much stands above the leather.
  // A big crowd won't fit side by side that way, so theirs are tall and narrow, with the money under the name. They lean
  // about the same point as the rest, so that they match once they're on the pile.
  var ORDINARY = { w: 262, show: 1.36, tall: 1.72, pic: 640 / 560, low: 0.028 };
  var NARROW = { w: 174, show: 2.03, tall: 2.4, pic: 1.5, low: 0.028, narrow: true, mid: 0.86 };
  /** A card out in front of the rail, with all of it on show. */
  function loose(w) { return { w: w, tall: 1.43, pic: 640 / 560, low: 0.055, loose: true }; }

  /** Their photo, or a plain card with their initial and a spade. */
  function photo(p, kind) {
    var w = kind.w, b = round(w * 0.036), across = w - b * 2, tall = round(across * kind.pic), down = kind.narrow ? round(w * 0.2) : 0;
    if (p.photo) {
      return div(box(b, b, across, tall, "overflow:hidden;background:#20242b;border-radius:" + round(w * 0.05) + "px"),
        '<img alt="" decoding="sync" src="' + safe(p.photo) + '" style="width:' + across + "px;height:" + tall + 'px;object-fit:cover">');
    }
    return div(box(0, b + down, w, round(w * 0.86), "color:" + INK + ";" + MIDDLE + type(ULTRAS, round(w * 0.78), round(w * 0.86))),
      safe(String(p.name || "?").charAt(0).toUpperCase())) + spade(round(w * 0.38), b + round(w * 0.79) + down, round(w * 0.24));
  }

  /** Their name, and what they've put in. A long name shrinks until it fits beside the money. */
  function caption(p, kind) {
    var w = kind.w, b = round(w * 0.036), side = b + round(w * 0.024), across = w - side * 2, name = String(p.name || "?"), money = String(p.money || "");
    var most = kind.narrow ? round(w * 0.25) : Math.min(round(w * 0.165), 60), beside = money && !kind.narrow ? wide(money, BLACK) * 0.78 + 0.35 : 0;
    var size = Math.floor(Math.min(most, across / (wide(name, BLACK) + beside))), tall = round((kind.narrow ? most : size) * 1.1);
    var y = b + round((w - b * 2) * kind.pic) + round(w * kind.low), css = BLACKS + "letter-spacing:-0.5px;white-space:nowrap;", grey = css + "color:#5d6470;";
    var html = div(box(side, y, across, tall, type(css + "color:#14171c;", size, tall)), safe(name));
    if (money && kind.narrow) html += div(box(side, y + tall - 2, across, 38, type(grey, 31, 38)), safe(money));
    else if (money) html += div(box(side, y, across, tall, type(grey + "text-align:right;", round(size * 0.78), tall)), safe(money));
    // Darker where it goes down behind the leather.
    if (!kind.loose) html += div(box(0, round(w * (kind.show - 0.1)), w, round(w * 0.2), shade("180deg", "top", "rgba(0,0,0,0),rgba(0,0,0,0.42) 60%")));
    return html;
  }

  /** A rubber stamp, for across their photo. */
  function stamp(w, text, colour, pad) {
    return box(round(w * 0.12), round(w * 0.74), round(w * 0.76), round(w * 0.36), MIDDLE + type(ULTRAS, stampSize(w, text), round(w * 0.295)) +
      "letter-spacing:-1px;border:" + round(w * 0.028) + "px solid " + colour + ";border-radius:" + round(w * 0.05) + "px;color:" + colour + ";background:" + pad);
  }
  function stampSize(w, text) { return fit(text, ULTRA, 0, w * 0.3, w * 0.64); }

  // ---- The screen ----------------------------------------------------------------------------------------------------

  /** One screen. `glide` is on for the TV: things move into place, each on a layer of its own that the TV's graphics chip moves. */
  function screen(root, glide) {
    function layer(order, css) { return add(root, LAYER + "z-index:" + order + ";" + (css || "")); }
    var roomLayer = layer(0, "background:#030405"), railLayer = layer(1), clothLayer = layer(2);
    var lightLayer = layer(3), wordLayer = layer(4), frontLayer = layer(5);
    var rooms = {}, cards = {}, pile = [], kind = ORDINARY, cloth = "", lit = "", back = "neon", table = null, light = null, words = null, front = null;

    function later(ms, job) { if (glide && ms) setTimeout(job, ms); else job(); }
    function at(x, y) {
      var to = x.toFixed(1) + "px," + y.toFixed(1) + "px";
      return glide ? "translate3d(" + to + ",0)" : "translate(" + to + ")";
    }
    function move(el, to, alpha, ms, ease, wait) { set(el, to, alpha, glide ? ms : 0, ease, wait); }
    function fadeIn(el, ms, wait) { if (glide) { set(el, null, 0); takeIn(el); set(el, null, 1, ms, "out", wait); } }
    function fadeOut(el, ms) { move(el, null, 0, ms, "io"); later(ms + 60, function () { drop(el); }); }
    function picture(name, w, tall) { return '<img alt="" decoding="sync" src="' + art(name) + '" style="width:' + w + "px;height:" + tall + 'px">'; }

    // -- The room and the table --

    /** Lay the cloth, and choose the card backs. */
    function lay(look) {
      var old = table;
      back = look.cards;
      if (cloth === look.cloth) return;
      cloth = look.cloth;
      // Last season's room isn't needed any more. A TV can be on for weeks, and hasn't much memory.
      later(1500, function () { for (var n in rooms) if (n !== cloth && n !== lit && n !== "red" && n !== "black") { drop(rooms[n]); delete rooms[n]; } });
      table = add(clothLayer, box(0, DROP, W, 992, glide ? turned("translateZ(0)") : ""), picture("table-" + cloth + ".webp", W, 992));
      if (old && glide) { fadeIn(table, 600); later(700, function () { drop(old); }); } else drop(old);
    }
    /** The cellar behind the players. Dim during a game, and it lights up for the big moments. */
    function room(name, strength, ms, ease) {
      var n;
      ready(name);
      lit = name;
      for (n in rooms) move(rooms[n], null, n === name ? strength : 0, ms, ease || "out");
    }
    /** Set one light by itself, at once. */
    function flicker(name, strength) { if (rooms[name]) set(rooms[name], null, strength); }
    /** Fetch a room before it's needed. A trace of it on screen makes the TV unpack the picture now, not halfway through a moment. */
    function ready(name) {
      if (!rooms[name]) rooms[name] = add(roomLayer, box(0, 0, W, 620, "opacity:0"), picture("room-" + name + ".jpg", W, name === "sign" ? 560 : 620));
      if (glide && rooms[name].style.opacity === "0") { set(rooms[name], null, 0.002); takeIn(rooms[name]); }
    }

    // -- The faces --

    function makeCard(parent, p, shape) {
      var w = shape.w, tall = round(w * shape.tall), edge = round(w * 0.034), corner = "border-radius:" + round(w * 0.075) + "px;", img;
      var mid = shape.mid ? w * shape.mid : tall / 2, about = w / 2 + "px " + mid.toFixed(1) + "px";
      var c = { p: p, kind: shape, tall: tall, mid: mid, corner: corner };
      c.el = add(parent, box(0, 0, w, tall, "-webkit-transform-origin:" + about + ";transform-origin:" + about));
      var shadow = "box-shadow:0 0 0 1px rgba(0,0,0,0.6),0 " + (shape.loose ? "30px 70px" : "18px 44px") + " rgba(0,0,0,0.75)";
      c.front = add(c.el, box(0, 0, w, tall, corner + "overflow:hidden;" + FACE + shadow + (p.star ? ",0 0 70px 6px rgba(255,200,70,0.6)" : "")));
      if (p.star) {
        // It's their birthday, so they get a gold edge.
        add(c.front, box(0, 0, w, tall, corner + GILT));
        add(c.front, box(edge, edge, w - edge * 2, tall, "border-radius:" + round(w * 0.045) + "px;" + FACE));
      }
      c.photo = add(c.front, "position:absolute;left:0;top:0", photo(p, shape));
      c.words = add(c.front, "position:absolute;left:0;top:0", caption(p, shape));
      img = c.photo.getElementsByTagName("img")[0];
      // A photo that won't load becomes the plain card. It's tried again now and then, in case that was only the wifi.
      if (img) img.onerror = function () { c.photo.innerHTML = photo({ name: p.name }, shape); c.retry = +new Date() + 300000; };
      return c;
    }
    function retryPhoto(c) {
      if (!c.retry || c.retry > +new Date()) return;
      var img = new Image();
      c.retry = +new Date() + 300000;
      img.onload = function () { c.retry = 0; c.photo.innerHTML = photo(c.p, c.kind); };
      img.src = c.p.photo;
    }

    /** Give a card its back before it's needed, or a new one if the host's changed them. */
    function backed(c) {
      // The faces on the rail are taller than a real card, as their feet are out of sight. The rest have it in the middle.
      var w = c.kind.w, tall = round(w * 1.4), y = c.kind.show ? 0 : round((c.tall - tall) / 2);
      if (!c.back) {
        c.back = add(c.el, box(0, y, w, tall, c.corner + "overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,0.6),0 18px 44px rgba(0,0,0,0.75)"));
        // Under its shade, if it's had some already.
        if (c.veil) c.el.insertBefore(c.back, c.veil);
        set(c.back, "scaleX(0.001)", null);
        c.back.style.visibility = "hidden";
      }
      if (c.backing !== back) { c.backing = back; c.back.innerHTML = picture("back-" + back + ".svg", w, tall); }
    }
    /** Turn a card over: it closes to a line, and opens out as the other side. */
    function turn(c, down, ms, wait) {
      if (!!c.down === down) return;
      c.down = down;
      backed(c);
      var shown = down ? c.back : c.front, hidden = down ? c.front : c.back;
      // Squeezed shut isn't quite gone: it would leave a hairline down the middle of the other side.
      function over() { if (c.down === down) { hidden.style.visibility = "hidden"; shown.style.visibility = "visible"; } }
      if (!glide || !ms) { set(shown, "none", null); set(hidden, "scaleX(0.001)", null); over(); return; }
      takeIn(c.el);
      set(hidden, "scaleX(0.001)", null, ms / 2, "shut", wait);
      set(shown, "scaleX(1)", null, ms / 2, "open", ms / 2 + (wait || 0));
      later(ms / 2 + (wait || 0), over);
    }
    /** A shadow over a card, so the one in front stands out. */
    function dim(c, much, ms) {
      if (!much && !c.veil) return;
      if (!c.veil) { c.veil = add(c.el, box(0, 0, c.kind.w, c.tall, c.corner + "background:#030508;opacity:0")); if (glide) takeIn(c.veil); }
      move(c.veil, null, much, ms, "io");
    }
    /** Put a card somewhere: its middle, its top, and how wide it should look. */
    function put(c, x, top, w, lean, ms, ease, wait) {
      var k = w / c.kind.w;
      move(c.el, at(x - c.kind.w / 2, top + (k - 1) * c.mid) + " rotate(" + lean.toFixed(2) + "deg) scale(" + k.toFixed(4) + ")", null, ms, ease, wait);
    }
    /** Stand a card behind the rail. sink: 0 is up, 1 is out of sight. */
    function stand(c, place, ms, ease, wait) {
      var show = place.w * (place.down ? 1.36 : c.kind.show);
      c.place = place; c.el.style.zIndex = place.order;
      put(c, place.x, rail(place.x) - show + (place.sink || 0) * (show + 70), place.w, slope(place.x) * 0.9, ms, ease, wait);
      dim(c, place.dim || 0, ms);
    }
    /** Where a card from the front lands: just over the end of the pile. Then it drops down behind the rail. */
    function landing() { return { x: 1780, w: 150, down: true, sink: -0.06, order: 39 }; }
    /** The same place, but down behind the rail. */
    function lower(place) { return { x: place.x, w: place.w, down: place.down, dim: place.dim, order: place.order, sink: 1 }; }
    function sinkAway(c) { stand(c, lower(c.place), 400); later(460, function () { drop(c.el); }); }

    /** Everyone behind the rail. `plan(list, keys)` says where each of them goes. */
    function people(list, plan, how) {
      var i, key, c, p, place, sign, places, keys = [], now = {}, rising = [];
      how = how || {};
      for (i = 0; i < list.length; i++) { key = "p" + list[i].name; while (keys.indexOf(key) >= 0) key += "+"; keys.push(key); }
      places = plan(list, keys);
      for (i = 0; i < list.length; i++) {
        key = keys[i]; p = list[i]; c = cards[key]; place = places[key]; sign = p.photo + (p.star ? "*" : "") + (kind.narrow ? "|" : "");
        if (c && !place.down && !place.sink && c.sign !== sign) { sinkAway(c); c = null; }
        if (!c && place.sink === 1) continue;
        if (!c) { c = makeCard(railLayer, p, kind); c.sign = sign; c.place = lower(place); }
        else if (!place.down && !place.sink && c.p.money !== p.money) { c.p = p; c.words.innerHTML = caption(p, c.kind); }
        now[key] = c;
        if (c.back) backed(c);
        retryPhoto(c);
        // Nobody sees it change over while it's behind the rail.
        if (c.place.sink === 1) { turn(c, !!place.down, 0); stand(c, lower(place), 0); if (place.sink !== 1) rising.push(key); }
      }
      for (key in cards) if (cards[key] !== now[key]) sinkAway(cards[key]);
      cards = now;
      if (glide && rising.length) takeIn(railLayer);
      for (i = 0; i < keys.length; i++) {
        c = now[keys[i]]; place = places[keys[i]];
        if (!c) continue;
        if (how.land === keys[i]) land(c, place, how.landing);
        else if (rising.indexOf(keys[i]) >= 0) stand(c, place, 610, "pop", 55 * rising.indexOf(keys[i]) + (how.wait || 0));
        else { turn(c, !!place.down, how.ms || 600); stand(c, place, how.ms || 600, how.ease); }
      }
    }

    function land(c, place, wait) {
      c.el.style.opacity = 0;
      stand(c, landing(), 0);
      later(wait, function () { c.el.style.opacity = 1; takeIn(c.el); stand(c, place, 300, "io"); });
    }

    /** Whoever's still in. The rest are on the pile, with the latest on top. `but` is out in front, so they're on neither. */
    function sortOut(list, keys, but) {
      var live = [], gone = [];
      keys.forEach(function (key, i) { if (key !== but) (list[i].is === "out" || list[i].is === "left" ? gone : live).push(key); });
      pile = pile.filter(function (key) { return gone.indexOf(key) >= 0; });
      pile = pile.concat(gone.filter(function (key) { return pile.indexOf(key) < 0; }));
      return live;
    }
    /** The usual seats: whoever's in along the rail, and whoever's out in a face-down pile at the end. */
    function seats(list, keys) {
      var i, live = sortOut(list, keys), place = {}, step, across, each, w, gap, x, empty;
      step = Math.min(74, 300 / Math.max(1, pile.length - 1)); across = pile.length ? 150 + (pile.length - 1) * step : 0;
      each = (1760 - across) / Math.max(1, live.length); kind = each < 200 ? NARROW : ORDINARY;
      w = round(Math.min(kind.w, each - 14)); gap = Math.min(w + 34, each); x = 960 - across / 2 - gap * (live.length - 1) / 2;
      for (i = 0; i < live.length; i++) {
        empty = list[keys.indexOf(live[i])].is === "empty";
        place[live[i]] = empty ? { x: x + gap * i, w: w, sink: 0.12, down: true, dim: 0.5, order: 30 + i } : { x: x + gap * i, w: w, order: 40 + i };
      }
      pile.forEach(onPile(place, 1780, step, 0.42));
      return place;
    }
    /** Lays out the pile, from its right-hand end. */
    function onPile(place, right, step, dim) {
      return function (key, i) { place[key] = { x: right - (pile.length - 1 - i) * step, w: 150, sink: 0.25, down: true, dim: dim, order: i }; };
    }
    /** Room in the middle for whoever `key` is: the rest move aside and into the shade. */
    function aside(key) {
      return function (list, keys) {
        var i, live = sortOut(list, keys, key), place = {}, half, w, x;
        if (key) place[key] = { x: 960, w: 200, sink: 1 };
        half = Math.ceil(live.length / 2); w = Math.min(218, Math.floor(690 / half) - 12);
        for (i = 0; i < live.length; i++) {
          x = i < half ? 726 - w / 2 - (half - 1 - i) * (w + 12) : 1194 + w / 2 + (i - half) * (w + 12) - (pile.length ? 14 * (i - half) : 0);
          place[live[i]] = { x: x, w: w, dim: 0.58, order: 40 + i };
        }
        pile.forEach(onPile(place, 1800, Math.min(74, 300 / pile.length), 0.6));
        return place;
      };
    }
    /** Everyone who didn't win, face down either side of whoever did. `half` = how far out the winner's cards reach. */
    function losers(winners, half) {
      return function (list, keys) {
        var i, rest = keys.slice(winners), place = {}, left, step, x;
        for (i = 0; i < winners; i++) place[keys[i]] = { x: 960, w: 200, sink: 1 };
        // They keep the order they were sitting in, so that nobody crosses over.
        rest.sort(function (a, b) { return (cards[a] ? cards[a].place.x : 0) - (cards[b] ? cards[b].place.x : 0) || keys.indexOf(a) - keys.indexOf(b); });
        left = Math.ceil(rest.length / 2); step = Math.min(150, (960 - half - 114 - 170) / Math.max(1, left - 1));
        for (i = 0; i < rest.length; i++) {
          x = i < left ? 960 - half - 114 - (left - 1 - i) * step : 960 + half + 114 + (i - left) * step;
          place[rest[i]] = { x: x, w: 160, sink: 0.42, down: true, dim: 0.5, order: i < left ? i : 99 - i };
        }
        return place;
      };
    }

    // -- The light and the words --

    /** The strip under the rail. A new colour fades in over the old one, and `fill` runs a full one out from the middle. */
    function shine(part, colour, fill) {
      var old = light, sign = colour === "christmas" ? "c" + bulbs(part) : colour + part.toFixed(4), now = +new Date(), html;
      if (old && !fill && (old.sign === sign || (glide && old.colour === colour && now - old.drawn < 4000 && Math.abs(old.part - part) < 0.02))) return;
      html = colour === "christmas" ? fairy(part) : strip(part, colour);
      if (old && old.colour === colour && !fill) { old.el.innerHTML = html; old.sign = sign; old.part = part; old.drawn = now; return; }
      light = { el: add(lightLayer, LAYER), colour: colour, sign: sign, part: part, drawn: now };
      if (fill && glide) grow(light.el, html, fill);
      else { light.el.innerHTML = html; if (old) fadeIn(light.el, 250); }
      if (old) fadeOut(old.el, 250);
    }
    /** Two halves, each uncovered from the middle by sliding a window one way and what's in it the other. */
    function grow(el, html, ms) {
      var side, hole, half;
      for (side = -1; side < 2; side += 2) {
        hole = add(el, box(side < 0 ? -20 : 960, 0, 980, H, "overflow:hidden"));
        half = add(hole, box(0, 0, 980, H, "overflow:hidden"));
        add(half, box(side < 0 ? 20 : -960, 0, W, H), html);
        set(hole, at(-980 * side, 0), null); set(half, at(980 * side, 0), null); takeIn(hole);
        set(hole, at(0, 0), null, ms, "out"); set(half, at(0, 0), null, ms, "out");
      }
      later(ms + 80, function () { el.innerHTML = html; });
    }
    /** On and off a few times, then on. */
    function blink(times) { if (light && glide) beat(light.el, times * 2); }
    function beat(el, left) {
      el.style.opacity = left % 2 || !left ? 1 : 0.12;
      if (left) later(left % 2 ? 230 : 190, function () { beat(el, left - 1); });
    }

    /** Put words on the cloth. With the same `key` as last time, only what's different is touched. A new one fades across. */
    function say(key, labels, pieces, wait) {
      var old = words, sign = labels.join("|"), i, was, now = {}, el;
      if (!old || old.key !== key) {
        el = add(wordLayer, LAYER);
        words = { key: key, el: el, labels: add(el, LAYER), pieces: {} };
        // The big words lie flat on the cloth, seen from your seat.
        words.flat = add(el, LAYER + "-webkit-transform-origin:960px 620px;transform-origin:960px 620px;" + turned("perspective(2000px) rotateX(19deg)"));
      }
      if (words.sign !== sign) { words.labels.innerHTML = labels.length ? printed(labels) : ""; words.sign = sign; }
      for (i = 0; i < pieces.length; i++) {
        was = words.pieces[pieces[i].key] || { el: add(words.flat) };
        if (was.css !== pieces[i].css) was.el.style.cssText = was.css = pieces[i].css;
        if (was.html !== pieces[i].html) was.el.innerHTML = was.html = pieces[i].html;
        now[pieces[i].key] = was;
      }
      for (i in words.pieces) if (!now[i]) drop(words.pieces[i].el);
      words.pieces = now;
      if (old === words) return words.pieces;
      if (old) fadeOut(old.el, 256);
      if (glide) { set(words.el, at(0, 26), 0); takeIn(words.el); set(words.el, at(0, 0), 1, 320, "out", wait || 160); }
      return words.pieces;
    }

    // -- What's out in front --

    /** The five cards, the winner, or whoever's going out. One lot at a time: `make` lays them out, and the last lot leaves. */
    function bring(key, make) {
      if (!make || (front && front.key === key)) return front;
      var wait = front ? 550 : 0;
      clear();
      front = { key: key, el: add(frontLayer, LAYER) };
      make(front, wait);
      return front;
    }
    function clear() {
      var old = front;
      front = null;
      if (old) later(old.leave && glide ? old.leave() : 0, function () { if (old.leave) drop(old.el); else fadeOut(old.el, 250); });
    }
    /** The winner's chips, on a soft shadow. */
    function chips(parent, w, x) {
      var tall = round(w * 0.4648), dark = "closest-side,rgba(0,0,0,0.62),rgba(0,0,0,0))";
      return add(parent, LAYER + "-webkit-transform-origin:" + x + "px 658px;transform-origin:" + x + "px 658px",
        div(box(x - 630, 520, 1260, 190, "background:-webkit-radial-gradient(center,ellipse " + dark + ";background:radial-gradient(ellipse " + dark)) +
        div(box(round(x - w / 2), 658 - tall, w, tall), picture("chips.webp", w, tall)));
    }

    return {
      glide: glide, lay: lay, room: room, ready: ready, flicker: flicker, shine: shine, blink: blink, say: say,
      people: people, seats: seats, aside: aside, losers: losers, landing: landing, bring: bring, clear: clear, chips: chips,
      card: makeCard, backed: backed, put: put, stand: stand, turn: turn, move: move
    };
  }

  // ---- How each thing looks ------------------------------------------------------------------------------------------

  function mmss(secs) { return Math.floor(secs / 60) + ":" + (secs % 60 < 10 ? "0" : "") + secs % 60; }
  function stillIn(g) { return g.players.filter(function (p) { return p.is === "in"; }).length; }

  // Red figures can't be read on these, so there 0:00 is white. The light still goes red.
  var WARM = ["red", "christmas", "pink"];
  /** A game, as it stands. `left` is what's on the clock now, in milliseconds. */
  function game(s, g, left, how) {
    var secs = Math.ceil(left / 1000), text = mmss(secs), size = text.length > 5 ? 304 : 372, short = text.length < 5;
    var mood = secs >= 60 ? "" : secs ? "low" : "out", colour = mood === "low" ? "rgb(255,196,40)" : mood ? (WARM.indexOf(g.look.cloth) < 0 ? "rgb(255,70,84)" : "#ffffff") : "";
    var held = !g.clock.running && secs > 0 && left < g.clock.of, name = g.clock.break ? "break" : held ? "paused" : "game", rows;
    var labels = [g.players.length ? stillIn(g) + " OF " + g.players.length + " LEFT" : "", g.pot + " IN PLAY", "BLINDS"];
    var blinds = [blind("small", g.blinds[0], 648), blind("big", g.blinds[1], 826)];
    how = how || {};

    s.clear();
    s.lay(g.look);
    s.people(g.players, s.seats, how);
    if (g.counting) {
      // What's on the clock doesn't matter any more.
      s.room(g.look.cloth, 0.3, 400);
      s.shine(1, g.look.cloth);
      rows = [giant("word", "COUNTING UP", 664, 260), under("line", "The winner\u2019s next.", 928, 72)];
      return s.say("counting", ["", g.pot + " IN PLAY", ""], rows, how.words);
    }
    s.room(mood ? "black" : g.look.cloth, name === "game" ? 0.42 : 0.3, 400);
    s.shine(secs ? Math.min(1, left / g.clock.of) : 1, held ? "pale" : mood || g.look.cloth);

    if (name === "game") {
      // A figure 1 is so narrow that it can start further out.
      rows = clock(text, short ? 205 : text.charAt(0) === "1" ? 100 : 136, 634 + (372 - size) * 0.49, size, colour);
      rows.push(piece("then", box(short ? 215 : 146, 966, 1100, 74, LINE + type(BLACKS, 62, 74) + GOLD), g.next ? "then " + g.next : "final blinds"));
      return s.say(name, labels, rows.concat(blinds), how.words);
    }
    // Held up, or on a break: one big word, and the time under it.
    if (name === "break") { labels[2] = "THEN"; size = 300; } else size = 276;
    s.say(name, labels, blinds.concat([
      piece("word", box(120, 636 + (300 - size) * 0.5, 1180, 285, LINE + type(ULTRAS, size, 285) + "letter-spacing:" + round(size * -0.034) + "px;" + LIT),
        name === "break" ? "BREAK" : "PAUSED"),
      piece("time", box(146, 903, 1180, 130, LINE + type(ULTRAS, 122, 130) + "letter-spacing:-3px;" + (colour ? "color:" + colour : GOLD)),
        name === "break" ? "back in " + text : text + " left")
    ]), how.words);
  }

  /** Between games: who's in, and when. Any seats still going are face-down cards. */
  function next(s, n, how) {
    var list = n.people.slice();
    while (list.length < 6) list.push({ name: "", photo: null, is: "empty" });
    s.clear();
    s.lay(n.look);
    s.room(n.look.cloth, 0.5, 700);
    s.people(list, s.seats, how);
    s.shine(1, n.look.cloth);
    s.say("next" + n.word + "|" + n.line, [n.label], [giant("word", n.word, 612, 380), under("line", n.line, 938, 72)], how && how.words);
  }

  function winnerWords(w) { return [giant("title", w.title, 692, 220), giant("money", w.money, 884, 158, GOLD)]; }
  /** Somebody's night: the cellar lights up, the chips are theirs and everyone else is face down along the rail. */
  function winner(s, w, how) {
    var n = w.winners.length, size = n === 1 ? 412 : n === 2 ? 350 : Math.min(310, Math.floor(1220 / n) - 20), half = (n * (size + 20) - 20) / 2;
    how = how || {};
    s.lay(w.look);
    s.room(w.look.cloth, 1, 500);
    s.people(w.winners.concat(w.others), s.losers(n, half), { ms: 800 });
    s.shine(1, w.look.cloth, how.fill);
    s.say("winner" + w.id + w.title + w.money, [], winnerWords(w), how.words);
    s.bring("winner" + w.id + w.title, function (f) {
      var i, c, y = 30 + (412 - size) * 0.72, off = n === 1 ? 0 : n === 2 ? 170 : 300;
      f.chips = off ? [s.chips(f.el, 1000, 960 - off), s.chips(f.el, 1000, 960 + off)] : [s.chips(f.el, 1090, 960)];
      f.cards = [];
      for (i = 0; i < n; i++) {
        c = s.card(f.el, w.winners[i], loose(size));
        c.x = 960 + (i - (n - 1) / 2) * (size + 20); c.y = y; c.lean = n === 1 ? 3 : (i - (n - 1) / 2) * 5;
        s.put(c, c.x, y, size, c.lean);
        f.cards.push(c);
      }
      f.leave = function () {
        f.chips.forEach(function (el) { s.move(el, null, 0, 350, "io"); });
        f.cards.forEach(function (one) { s.put(one, one.x, one.y - 800, size, one.lean, 450, "io"); });
        return 460;
      };
    });
  }

  var SCAN = "Scan the big card with your phone,<br>or open the app and tap these five.", ASLEEP = "Press OK for five new cards.";
  /** Waiting to be connected: five cards to tap and a big one to scan. `how.text` replaces the usual words. */
  function code(s, c, left, how) {
    var asleep = !!(how && how.asleep), text = (how && how.text) || (asleep ? ASLEEP : SCAN), f;
    s.lay(c.look);
    s.room("sign", asleep || !c.cards.length ? 0.3 : 1, 400);
    s.people([], s.seats);
    s.shine(asleep ? 0 : Math.min(1, left / 600000), c.look.cloth);
    s.say("", [], []);
    f = s.bring("code" + c.cards.join(""), function (f, wait) { f.all = []; if (c.cards.length) deal(s, f, c, wait); });
    if (f.text !== text) {
      f.text = text;
      if (f.words) s.move(f.words, null, 0, 250, "io");
      f.words = add(f.el, box(698, 281, 1130, 120, type("font-weight:600;", 43, 57) +
        "opacity:0;color:rgba(255,255,255,0.94);text-shadow:0 2px 10px #000,0 0 26px #000"), text);
      takeIn(f.words);
      s.move(f.words, null, 1, 350, "out", 300);
    }
    if (asleep && !f.asleep) f.all.forEach(function (one, i) { s.turn(one, true, 500, i * 90); });
    f.asleep = asleep;
  }
  /** Five from the corner of the screen, and the big one from the side. They're swept off again when it's time to go. */
  function deal(s, f, c, wait) {
    var i, k, w = 212, one, blocks = +c.qr.size, small = "0 2px 0 #b9b7ab,0 26px 40px rgba(0,0,0,0.55),0 6px 12px rgba(0,0,0,0.5)";
    function letters(size, tall, gap) { return "text-align:center;color:" + INK + ";" + type(ULTRAS, size, tall) + "letter-spacing:" + gap + "px"; }
    for (i = 0; i < 5; i++) {
      k = i - 2;
      one = plain(f.el, w, 297, 17, small, div(box(0, 11, w, 191, letters(182, 191, c.cards[i].length > 1 ? -15 : 0)), safe(c.cards[i])) + spade(71, 201, 70));
      one.x = 700 + i * 226 + w / 2; one.y = 660 + k * k * 5; one.lean = k * 2.2;
      f.all.push(one);
    }
    // The blocks are drawn a hair too big, or the lines between them show once the card's at an angle.
    one = plain(f.el, 500, 740, 40, "0 3px 0 #b9b7ab,0 40px 70px rgba(0,0,0,0.7),0 10px 20px rgba(0,0,0,0.5)",
      '<svg viewBox="0 0 ' + blocks + " " + blocks + '" style="' + box(44, 44, 412, 412) + '"><path d="' + safe(c.qr.path) +
      '" fill="#0b0d10" stroke="#0b0d10" stroke-width="0.06"/></svg>' + div(box(0, 492, 500, 208, letters(118, 104, -5)), "SCAN<br>ME"));
    one.x = 354; one.y = 232; one.lean = -4;
    f.all.push(one);

    if (s.glide) {
      f.all.forEach(function (one, i) { if (i < 5) s.put(one, 2160, -420, w, 150); else s.put(one, -546, 232, 500, -28); });
      takeIn(f.el);
    }
    f.all.forEach(function (one, i) { s.put(one, one.x, one.y, one.kind.w, one.lean, i < 5 ? 420 : 600, "out", wait + (i < 5 ? 450 + i * 180 : 100)); });
    f.leave = function () {
      s.move(f.words, null, 0, 300, "io");
      f.all.forEach(function (one, i) {
        if (i < 5) s.put(one, one.x + 1500, one.y + 120, w, one.lean + 40, 500, "io", 80 + i * 50);
        else s.put(one, one.x - 900, one.y, 500, one.lean - 24, 550, "io", 60);
      });
      return 840;
    };
  }
  /** A card that isn't anybody's. */
  function plain(parent, w, tall, corner, shadow, html) {
    var c = { el: add(parent, box(0, 0, w, tall)), kind: { w: w }, tall: tall, mid: tall / 2, corner: "border-radius:" + corner + "px;" };
    c.front = add(c.el, box(0, 0, w, tall, c.corner + STOCK + "box-shadow:" + shadow), html);
    return c;
  }

  /** Any of them. */
  function show(s, what, left, how) {
    if (what.show === "game") game(s, what, left === undefined ? what.clock.left : left, how);
    if (what.show === "next") next(s, what, how);
    if (what.show === "winner") winner(s, what, how);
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
    css = font("PokerTV", 600, "geist-600") + font("PokerTV", 900, "geist-900") + font("PokerTV Ultra", 400, "geist-ultra") +
      ".ptv,.ptv *{margin:0;padding:0;box-sizing:border-box;border:0 solid}.ptv img,.ptv svg{display:block;max-width:none;max-height:none}" +
      ".ptv{font:600 16px/1.2 PokerTV,Arial,sans-serif;letter-spacing:normal;word-spacing:normal;text-align:left;text-transform:none;text-indent:0;" +
      "white-space:normal;color:#fff;-webkit-user-select:none;user-select:none;-webkit-text-size-adjust:100%}";
    el.id = "ptv-style";
    el.appendChild(document.createTextNode(css));
    document.getElementsByTagName("head")[0].appendChild(el);
  }

  window.PokerTV = {
    still: still, screen: screen, show: show, move: set, dress: dress, art: art, add: add, drop: drop, takeIn: takeIn, box: box, loose: loose, stamp: stamp,
    stampSize: stampSize, giant: giant, under: under, winnerWords: winnerWords, mmss: mmss, CREAM: CREAM, GOLD: GOLD, LAYER: LAYER, W: W, H: H
  };
})();
