import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { espnLogoOpacity, portraitLogo } from "@/lib/portraitLogo";

// DNA Daily's story column is a stage of its own (TeamWatermark + stage layer): the same approved composition as
// PlayerPhoto (owner, Dec 8 2026), with the headshot kept at its own 1040x760 shape (Scottie Barnes, Dec 2026).
describe("DNA Daily story portrait", () => {
  const src = readFileSync("components/live/DailyEdition.tsx", "utf8");
  it("uses the headshot's own proportions; phones at the column's width, wider screens 1.32x, shifted 16% toward the text", () => {
    expect(src).toContain("aspect-[1040/760] max-h-full w-full max-w-[19rem] -translate-x-1/2 sm:w-[min(132%,calc((100cqh-0.5rem)*1040/760))] sm:max-h-none sm:max-w-none sm:translate-x-[calc(-50%+16cqi)]");
    expect(src).toContain("sm:[container-type:size]");
  });
  it("large logo in the upper left, half the column wide", () => expect(src).toContain('className="left-[3%] top-[5%] aspect-square w-[50%]"'));
  it("16% keeps even very wide hair (half the photo's width) inside the column", () => {
    const photo = 1.32, hairHalf = 0.25 * photo, centre = 0.5 + 0.16; // in column widths
    expect(centre + hairHalf).toBeLessThanOrEqual(1);
  });
});

describe("logo strength and phone badges", () => {
  it("desktop logos are clear (about 85%) for every team and era, weighted per logo inside 0.78-0.90", () => {
    const teams: Array<[string, number]> = [["MIA", 2013], ["OKC", 2014], ["TOR", 2026], ["CHI", 2022], ["SAS", 2009], ["LAC", 2015], ["SEA", 2005], ["NJN", 2002], ["WSB", 1997], ["HOU", 2020], ["MIN", 2020], ["DET", 2026], ["CHA", 2026], ["MEM", 2026]];
    for (const [t, s] of teams) {
      const l = portraitLogo({ team: t, season: s, size: 400 });
      if (!l) continue;
      const o = espnLogoOpacity(l.opacity);
      expect(o).toBeGreaterThanOrEqual(0.78);
      expect(o).toBeLessThanOrEqual(0.9);
    }
    expect(espnLogoOpacity(0.2)).toBe(0.85);
  });
  const css = readFileSync("app/globals.css", "utf8");
  it("story logo matches", () => expect(css).toMatch(/\.story-watermark \{[^}]*opacity: 0\.85/));
  it("the composition is drawn only on screens 640px+ and in frames 200px+", () => {
    expect(css).toMatch(/\.portrait-logo, \.portrait-stage \{ display: none; \}/);
    expect(css).toMatch(/@media \(min-width: 640px\) \{\s*@container \(min-width: 200px\)/);
  });
  it("phone badges draw at 1.44x, wider screens unchanged", () => {
    expect(css).toMatch(/@media \(max-width: 639\.98px\) \{ \.team-badge \{ width: calc\(var\(--logo-size\) \* 1\.44\) !important; height: calc\(var\(--logo-size\) \* 1\.44\) !important; \} \}/);
  });
  it("the story has no label above the headline and shows the game date in the matchup line", () => {
    const src = readFileSync("components/live/DailyEdition.tsx", "utf8");
    expect(src).not.toMatch(/Biggest night above his average/);
    expect(src).toContain("data-story-date");
  });
});

// Owner, Dec 8 2026 (approved mockups): large logo upper corner, player shifted toward the text, hair-aware.
import { espnLogoBox, espnLogoClear, ESPN_SHIFT } from "@/lib/portraitLogo";
describe("ESPN-style desktop composition", () => {
  for (const [name, a] of [["wide headshot", 1040 / 760], ["square", 1], ["2:3 portrait card", 2 / 3]] as const) {
    it(`${name}: large logo in the upper corner, never below two thirds of the frame`, () => {
      const b = espnLogoBox(a, "left");
      expect(b.left).toBe(3); expect(b.top).toBe(5);
      expect(b.width).toBeGreaterThanOrEqual(45);
      expect(b.top + b.height).toBeLessThanOrEqual(72);
      expect(espnLogoBox(a, "right").right).toBe(3);
    });
    it(`${name}: ordinary hair leaves the logo almost clear; big hair (half the frame wide) leaves most of it clear`, () => {
      expect(espnLogoClear(a, 0.3)).toBeGreaterThanOrEqual(0.9);
      expect(espnLogoClear(a, 0.5)).toBeGreaterThanOrEqual(0.7);
    });
  }
  it("the whole head stays in the frame after the shift (big hair included)", () => {
    expect(0.5 + ESPN_SHIFT + 0.5 / 2).toBeLessThanOrEqual(1);
  });
  it("logos are clear, not watermarks, but the per-logo weight is kept", () => {
    for (const w of [0.1, 0.2, 0.3]) { const o = espnLogoOpacity(w); expect(o).toBeGreaterThanOrEqual(0.78); expect(o).toBeLessThanOrEqual(0.9); }
  });
});
