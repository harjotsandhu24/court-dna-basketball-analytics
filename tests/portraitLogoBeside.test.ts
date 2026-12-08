import { describe, expect, it } from "vitest";
import { logoBehindSide, logoVisibleShare, NBA_FACE } from "@/lib/portraitLogo";

// Owner's decision (Dec 8 2026): on wider screens a larger, recognizable logo sits behind the portrait on the side away
// from the text, visible around the head and shoulders.
describe("team logo behind the portrait, to one side", () => {
  const frames: Array<[string, number, number, number]> = [
    ["wide headshot 1040x760", 1040 / 760, NBA_FACE.height, NBA_FACE.top],
    ["square", 1, NBA_FACE.height, NBA_FACE.top],
    ["framed 2:3 portrait card", 2 / 3, 0.26, 0.2],
  ];
  for (const [name, a, fh, ft] of frames) {
    for (const side of ["left", "right"] as const) {
      it(`${name}, ${side}: large, anchored to that side, mostly visible beside the head, above the waist`, () => {
        const b = logoBehindSide(a, fh, ft, side);
        expect(b[side]).toBe(2);
        expect(b.width).toBeGreaterThanOrEqual(30);                 // recognizable: at least 30% of the frame's width
        expect(logoVisibleShare(a, fh, b)).toBeGreaterThanOrEqual(0.5);
        expect(b.top + b.height).toBeLessThanOrEqual(72);
      });
    }
  }
});

// DNA Daily's story photo draws its logo separately (TeamWatermark); it must sit where PlayerPhoto would put it, and
// the frame must keep the headshot's own 1040x760 shape so the shoulders are not trimmed (Scottie Barnes, Dec 2026).
import { readFileSync } from "node:fs";
describe("DNA Daily story portrait", () => {
  const src = readFileSync("components/live/DailyEdition.tsx", "utf8");
  it("uses the headshot's own proportions; phones at the column's width, wider screens 1.32x (owner, Dec 8)", () => {
    expect(src).toContain("aspect-[1040/760] max-h-full w-full max-w-[19rem] -translate-x-1/2 sm:w-[min(132%,calc((100cqh-0.5rem)*1040/760))] sm:max-h-none sm:max-w-none");
    expect(src).toContain("sm:[container-type:size]");
  });
  it("keeps the logo where logoBehindSide puts it in the column, re-expressed in the 1.32x box", () => {
    const b = logoBehindSide(1040 / 760, NBA_FACE.height, NBA_FACE.top, "left");
    const k = 1.32, r = (v: number) => Math.round(v * 10) / 10;
    const left = r((((k - 1) / 2) * 100 + b.left!) / k), width = r(b.width / k);
    expect(src).toContain(`left-[${left}%] top-[${b.top}%] aspect-square w-[${width}%]`);
  });
});

// Owner, Dec 8 2026: desktop logos about 65% opaque; phone badges ~20-25% larger; DNA Daily story without the label.
import { desktopLogoOpacity, DESKTOP_LOGO_OPACITY, portraitLogo } from "@/lib/portraitLogo";
describe("logo strength and phone badges", () => {
  it("desktop logos draw at about 65% for every team and era, weighted per logo inside 0.58-0.70", () => {
    expect(DESKTOP_LOGO_OPACITY).toBe(0.65);
    const teams: Array<[string, number]> = [["MIA", 2013], ["OKC", 2014], ["TOR", 2026], ["CHI", 2022], ["SAS", 2009], ["LAC", 2015], ["SEA", 2005], ["NJN", 2002], ["WSB", 1997], ["HOU", 2020], ["MIN", 2020]];
    for (const [t, s] of teams) {
      const l = portraitLogo({ team: t, season: s, size: 400 });
      if (!l) continue;
      const o = desktopLogoOpacity(l.opacity);
      expect(o).toBeGreaterThanOrEqual(0.58);
      expect(o).toBeLessThanOrEqual(0.7);
    }
    expect(desktopLogoOpacity(0.2)).toBe(0.65);
  });
  const css = readFileSync("app/globals.css", "utf8");
  it("story watermark matches", () => expect(css).toMatch(/\.story-watermark \{[^}]*opacity: 0\.65/));
  it("phone badges draw at 1.44x, wider screens unchanged", () => {
    expect(css).toMatch(/@media \(max-width: 639\.98px\) \{ \.team-badge \{ width: calc\(var\(--logo-size\) \* 1\.44\) !important; height: calc\(var\(--logo-size\) \* 1\.44\) !important; \} \}/);
  });
  it("the story has no label above the headline and shows the game date in the matchup line", () => {
    const src = readFileSync("components/live/DailyEdition.tsx", "utf8");
    expect(src).not.toMatch(/Biggest night above his average/);
    expect(src).toContain("data-story-date");
  });
});
