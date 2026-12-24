/* Share to TV, what's changed: compares each answer with the last, and says which big moments to play.
 *
 * Nothing in here touches the page, so src/lib/tv-art.test.ts can load it and check it. Old-style script, like the rest.
 *
 *   var memory = PokerTVChanges.start();
 *   var moments = PokerTVChanges.watch(memory, answer, now, gap);
 *
 * After that, memory.now is what to draw. In a game that isn't always what the server just said: someone who's gone out
 * stays on the rail until it's sure, and everyone keeps their place while the chips are being counted. */
(function (window) {
  "use strict";

  var SETTLED = 6000; // what someone cashed out for is typed a figure at a time, so wait for it to stop changing

  function start() { return { at: 0, now: null, holds: {}, blinds: null, counting: false, last: null, won: null }; }

  function copy(from, changes) {
    var to = {}, k;
    for (k in from) to[k] = from[k];
    for (k in changes) to[k] = changes[k];
    return to;
  }
  /** Everyone by name. Two Sams are "Sam" and "Sam+". */
  function byName(players) {
    var all = {}, i, key;
    for (i = 0; i < players.length; i++) {
      key = "p" + players[i].name;
      while (all[key]) key += "+";
      all[key] = players[i];
    }
    return all;
  }
  function count(players, is) {
    return players.filter(function (p) { return p.is === is; }).length;
  }
  /** Everyone as the server has them, but still in, out or gone as the TV last had them. */
  function asTheyWere(players, was) {
    var now = byName(players), list = [], key;
    for (key in now) list.push(was[key] ? copy(now[key], { is: was[key].is, took: was[key].took }) : now[key]);
    return list;
  }

  /** The next answer for a game that's already on the TV. */
  function sameGame(memory, answer, now) {
    var was = byName(memory.now.players), is = byName(answer.players), key, hold, p, changing = 0, sure = [], moments = [], shown;

    for (key in is) if (was[key] && was[key].is === "in" && is[key].is !== "in") changing++;

    // The chips are being counted, or it looks like it: nobody's left in, or nearly everyone's gone at once. Nobody's
    // really leaving, so they all stay where they were until there's a winner.
    if (answer.counting || (answer.players.length && !count(answer.players, "in")) || (changing > 2 && count(answer.players, "in") < 2)) {
      memory.counting = true;
      memory.holds = {};
      memory.now = copy(answer, { counting: true, players: asTheyWere(answer.players, was) });
      return moments;
    }
    // Back to the game after all. Whatever changed in the meantime isn't news.
    if (memory.counting) return takeAsItIs(memory, answer);

    for (key in is) {
      p = is[key]; hold = memory.holds[key];
      if (!was[key] || was[key].is !== "in" || p.is === "in") { delete memory.holds[key]; continue; }
      // Someone's out once a second answer says so.
      if (!hold || hold.is !== p.is || hold.took !== p.took) memory.holds[key] = { is: p.is, took: p.took, since: now };
      else if (p.is === "out" || now - hold.since >= SETTLED) sure.push(key);
    }
    for (key in memory.holds) if (!is[key]) delete memory.holds[key];

    // Whoever isn't certain yet stays on the rail. The rest go one after the other, so "7 left" comes before "6 left".
    shown = answer.players;
    for (key in memory.holds) shown = change(shown, key, { is: "in", took: undefined });
    sure.sort(function (a, b) { return memory.holds[a].since - memory.holds[b].since; });
    sure.forEach(function (who) {
      shown = change(shown, who, { is: is[who].is, took: is[who].took });
      delete memory.holds[who];
      moments.push({ play: is[who].is, key: who, who: is[who], left: count(shown, "in"), game: copy(answer, { players: shown }) });
    });
    memory.now = copy(answer, { players: shown });

    // During a break the blinds are already the next ones, so wait until people are playing them. A host putting the
    // blinds right adds one to the level too, so they have to have gone up as well.
    if (!answer.clock.break) {
      if (memory.blinds && answer.level > memory.blinds.level && answer.bigBlind > memory.blinds.big) moments.push({ play: "up", game: memory.now });
      memory.blinds = { level: answer.level, big: answer.bigBlind };
    }
    return moments;
  }
  function change(players, key, changes) {
    var all = byName(players), list = [], k;
    for (k in all) list.push(k === key ? copy(all[k], changes) : all[k]);
    return list;
  }

  /** A game that's new to this TV, or that it lost track of: show it the way it is. */
  function takeAsItIs(memory, answer) {
    memory.now = answer;
    memory.holds = {};
    memory.counting = false;
    memory.blinds = answer.clock.break ? null : { level: answer.level, big: answer.bigBlind };
    return [];
  }

  /** The TV's only just come to a game that's being counted. Anyone who's "left" is most likely having their chips typed in. */
  function halfCounted(answer, was) {
    if (was && was.show === "game" && was.id === answer.id) return copy(answer, { players: asTheyWere(answer.players, byName(was.players)) });
    return copy(answer, { players: answer.players.map(function (p) { return p.is === "left" ? copy(p, { is: "in", took: undefined }) : p; }) });
  }

  /**
   * Takes in an answer, and says what to play, in order. `gap` is how long it can have been since the last answer: any
   * longer and it's old news, so just show how things are.
   */
  function watch(memory, answer, now, gap) {
    // A TV can put its own clock right, so it can have been less than no time as well.
    var was = memory.now, late = !was || now < memory.at || now - memory.at > (gap || 30000), last = memory.last, moments = [];
    memory.at = now;

    if (answer.show === "game") {
      memory.last = { id: answer.id, look: answer.look, stars: answer.players.filter(function (p) { return p.star; }).map(function (p) { return p.name; }) };
      if (!late && was.show === "game" && was.id === answer.id) return sameGame(memory, answer, now);
      takeAsItIs(memory, answer.counting ? halfCounted(answer, was) : answer);
      memory.counting = answer.counting;
      if (late) return moments;
      if (was.show === "code") return [{ play: "connected" }];
      // Nobody's gone out yet and it hasn't been on this TV before, so it's only just started.
      if ((!last || last.id !== answer.id) && !answer.counting && count(answer.players, "in") === answer.players.length) {
        moments.push({ play: "deal", game: answer });
      }
      return moments;
    }

    memory.now = answer;
    if (answer.show === "winner" && last && last.id === answer.id) {
      // This TV watched the game, so keep the cloth they played on, and the gold edge if it's their birthday.
      memory.now = copy(answer, {
        look: last.look,
        winners: answer.winners.map(function (p) { return last.stars.indexOf(p.name) < 0 ? p : copy(p, { star: true }); })
      });
    }
    // Once is enough, even if another game's been started and scrapped since.
    if (answer.show === "winner" && memory.won !== answer.id && !late && was.show !== "code") moments.push({ play: "winner", winner: memory.now });
    if (answer.show === "winner") memory.won = answer.id;
    if (!late && was.show === "code" && answer.show !== "code") moments.push({ play: "connected" });
    return moments;
  }

  /** Whether a moment that's been waiting its turn is still true: they might have bought back in by now. */
  function holds(moment, show) {
    var who;
    if (moment.play === "connected") return show.show !== "code";
    if (moment.play === "winner") return show.show === "winner" && show.id === moment.winner.id;
    if (show.show !== "game" || show.id !== moment.game.id || show.counting) return false;
    if (moment.play === "up") return show.bigBlind === moment.game.bigBlind;
    if (moment.play === "deal") return true;
    who = byName(show.players)[moment.key];
    return !!who && who.is === moment.play;
  }

  window.PokerTVChanges = { start: start, watch: watch, holds: holds };
})(window);
