import { describe, expect, it } from "vitest";
import { goOn, goTo, noteTap, readTrail, slides, startTrail, tabFor, wayTo } from "./page-moves";

describe("tabFor", () => {
  it("knows which tab each page sits under", () => {
    expect(tabFor("/")).toBe("home");
    expect(tabFor("/games/history/ab12")).toBe("games");
    expect(tabFor("/games/poll")).toBe("polls");
    expect(tabFor("/profile/kai")).toBe("players");
    expect(tabFor("/login")).toBe("me");
    expect(tabFor("/leaderboards")).toBeNull();
  });
});

describe("slides", () => {
  it("slides between ordinary pages", () => {
    expect(slides("/", "/games")).toBe(true);
    expect(slides("/games", "/games/history/ab12")).toBe(true);
    expect(slides("/games/poll", "/games/create")).toBe(true);
    expect(slides("/players", "/profile/kai")).toBe(true);
    expect(slides("/account", "/install")).toBe(true);
    expect(slides("/admin", "/admin/invites")).toBe(true);
  });

  it("never slides into or out of the live table, log-in, invites or the recap", () => {
    for (const still of ["/games/ab12", "/games/ab12/watch", "/games/ab12/tv", "/login", "/signup", "/in/xyz", "/rsvp/tok", "/recap/2026", "/recap/2026/story", "/offline"]) {
      expect(slides("/", still), still).toBe(false);
      expect(slides(still, "/"), still).toBe(false);
    }
  });

  it("isn't fooled by pages that only sound like those", () => {
    expect(slides("/", "/install")).toBe(true);
    expect(slides("/", "/games/history/poll")).toBe(true);
  });

  it("does nothing when only a filter changed", () => {
    expect(slides("/leaderboards", "/leaderboards")).toBe(false);
  });
});

describe("wayTo", () => {
  const byTab = (from: string, to: string) => {
    noteTap(to, "tab");
    return wayTo(from, to);
  };

  it("opens a page from the right", () => {
    expect(wayTo("/games", "/games/history/ab12")).toBe("open");
  });

  it("moves tabs the way the green pill does", () => {
    expect(byTab("/", "/games")).toBe("right");
    expect(byTab("/players", "/games/poll")).toBe("left");
    expect(byTab("/profile/kai", "/account")).toBe("right");
    // Up to the tab you're already under.
    expect(byTab("/profile/kai", "/players")).toBe("left");
  });

  it("goes back for a Back link that has no page to step back to", () => {
    noteTap("/games?past=1", "back");
    expect(wayTo("/games/history/ab12", "/games")).toBe("back");
  });

  it("forgets a tap once it's been used, or when another page came up instead", () => {
    byTab("/", "/games");
    expect(wayTo("/", "/games")).toBe("open");
    noteTap("/players", "tab");
    expect(wayTo("/", "/stats")).toBe("open");
    expect(wayTo("/stats", "/players")).toBe("open");
  });
});

describe("the trail", () => {
  const at = (path: string, y: number) => ({ path, y, tall: 0 });

  it("goes back to where you were on the page before", () => {
    let trail = startTrail("/players");
    trail.stops[0].y = 420;
    trail = goOn(trail, "/profile/kai");
    expect(trail).toEqual({ stops: [at("/players", 420), at("/profile/kai", 0)], at: 1 });
    expect(goTo(trail, "/players")).toMatchObject({ way: "back", trail: { at: 0 } });
  });

  it("goes forward again", () => {
    const trail = { stops: [at("/players", 420), at("/profile/kai", 90)], at: 0 };
    expect(goTo(trail, "/profile/kai")).toMatchObject({ way: "open", trail: { at: 1 } });
  });

  it("looks back before forward when a page is on both sides", () => {
    const trail = { stops: [at("/games", 10), at("/", 0), at("/games", 700)], at: 1 };
    expect(goTo(trail, "/games")).toMatchObject({ way: "back", trail: { at: 0 } });
  });

  it("can jump more than one page", () => {
    const trail = { stops: [at("/", 55), at("/games", 1), at("/games/history/a", 2)], at: 2 };
    expect(goTo(trail, "/")).toMatchObject({ way: "back", trail: { at: 0 } });
  });

  it("forgets what was ahead when you go somewhere new", () => {
    const trail = { stops: [at("/", 5), at("/games", 1)], at: 0 };
    expect(goOn(trail, "/players").stops.map((s) => s.path)).toEqual(["/", "/players"]);
  });

  it("starts afresh on a page it has no memory of", () => {
    expect(goTo(startTrail("/games"), "/stats")).toEqual({ trail: startTrail("/stats"), way: "back" });
  });

  it("never grows without end", () => {
    let trail = startTrail("/");
    for (let i = 0; i < 200; i++) trail = goOn(trail, `/profile/p${i}`);
    expect(trail.stops).toHaveLength(50);
    expect(trail.stops[trail.at].path).toBe("/profile/p199");
  });
});

describe("readTrail", () => {
  it("picks up after a refresh, but only for the same page", () => {
    const saved = JSON.stringify({ stops: [{ path: "/players", y: 420, tall: 2000 }, { path: "/profile/kai", y: 0, tall: 0 }], at: 1 });
    expect(readTrail(saved, "/profile/kai").at).toBe(1);
    expect(readTrail(saved, "/profile/kai").stops[0]).toEqual({ path: "/players", y: 420, tall: 2000 });
    expect(readTrail(saved, "/games")).toEqual(startTrail("/games"));
  });

  it("copes with nothing, or rubbish", () => {
    const rubbish = ['{"stops":[{"path":1}],"at":0}', '{"stops":[],"at":3}', '{"stops":[{"path":"/","y":5}],"at":0}'];
    for (const saved of [null, "", "{}", "[]", "null", ...rubbish]) {
      expect(readTrail(saved, "/")).toEqual(startTrail("/"));
    }
  });
});
