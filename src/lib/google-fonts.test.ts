import { describe, it, expect } from "vitest";
import { googleFontsCssUrl, parseGoogleFontsCss } from "./google-fonts";

describe("google fonts helpers", () => {
  it("builds one CSS url for every family and weight", () => {
    expect(
      googleFontsCssUrl([
        { family: "Geist", weights: [900, 600] },
        { family: "Geist Mono", weights: [500] },
      ]),
    ).toBe("https://fonts.googleapis.com/css2?family=Geist:wght@600;900&family=Geist+Mono:wght@500");
  });

  it("parses each @font-face block", () => {
    const css = `/* latin */
@font-face {
  font-family: 'Geist';
  font-style: normal;
  font-weight: 600;
  src: url(https://fonts.gstatic.com/s/geist/a.ttf) format('truetype');
}
@font-face {
  font-family: 'Geist Mono';
  font-style: normal;
  font-weight: 700;
  src: url(https://fonts.gstatic.com/s/geistmono/b.ttf) format('truetype');
}`;
    expect(parseGoogleFontsCss(css)).toEqual([
      { family: "Geist", weight: 600, url: "https://fonts.gstatic.com/s/geist/a.ttf" },
      { family: "Geist Mono", weight: 700, url: "https://fonts.gstatic.com/s/geistmono/b.ttf" },
    ]);
  });
});
