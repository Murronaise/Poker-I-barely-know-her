import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Sparkline from "./Sparkline";

const render = (data: number[], positive = true) =>
  renderToStaticMarkup(createElement(Sparkline, { data, positive, width: 60, height: 22 }));

describe("Sparkline rendering", () => {
  it("renders nothing for no data", () => {
    expect(render([])).toBe("");
  });

  it("renders a single dot (circle) and no filled area for one point", () => {
    const html = render([25]);
    expect(html).toContain("<circle");
    expect(html).not.toContain("<polygon");
    expect(html).not.toContain("<polyline");
  });

  it("renders a plain line with no filled area for two points", () => {
    const html = render([25, 10]);
    expect(html).toContain("<polyline");
    expect(html).not.toContain("<polygon");
    expect(html).not.toContain("<circle");
  });

  it("renders the filled area for three or more points", () => {
    const html = render([0, 0, 0, 5, 10, 15]);
    expect(html).toContain("<polygon");
    expect(html).toContain("<polyline");
  });

  it("uses red for a negative trend and green for a positive one", () => {
    expect(render([5], false)).toContain("#ef4444");
    expect(render([5], true)).toContain("#39FF14");
  });
});
