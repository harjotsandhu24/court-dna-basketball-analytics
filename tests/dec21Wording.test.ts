import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PlayingStyleBars from "@/components/PlayingStyleBars";
import { eligibleSeason } from "@/lib/archetypeFan";
import type { PlayerSeasonRecord } from "@/lib/types";

/** Dec 21 brief, stage 1: wording that keeps the statistical meaning exact. */
const ROOT = path.join(__dirname, "..");
const src = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const season = (y: number): PlayerSeasonRecord[] => JSON.parse(src(`public/data/seasons/${y}.json`));
const text = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&rsquo;/g, "'").replace(/\s+/g, " ");

describe("Playing Style labels (§6)", () => {
  const r = season(2020).find((x) => x.player === "Jayson Tatum")!;
  const h = renderToStaticMarkup(createElement(PlayingStyleBars, { traits: r.traits, seasonLabel: r.season_label, eligible: eligibleSeason(r), inlineMeans: false }));
  it("no 'Above/Near/Below middle'; pills only for top/bottom 25%; every percentile still shown", () => {
    expect(text(h)).not.toMatch(/middle rating|Above middle|Near middle|Below middle/);
    for (const [, v] of Object.entries(r.traits)) {
      if (v == null) continue;
      expect(h).toContain(`data-style-value="${v}"`);
      const shown = Math.round(v);
      const row = h.split(`data-style-value="${v}"`)[1].split("</li>")[0];
      if (shown >= 75 || shown <= 25) expect(row).toMatch(/data-style-band="(Top|Bottom) (10|25)%"/);
      else expect(row).not.toContain("data-style-band");
    }
  });
  it("names the comparison group and says what the 50th means", () => {
    expect(text(h)).toContain("Percentile vs. 2019-20 eligible players");
    expect(text(h)).toContain("50th = the middle of the group.");
    expect(text(h)).toContain("higher means more of it, not better");
  });
});

describe("percentile is never called an average (§4)", () => {
  it("homepage Compare preview: 50 is the middle player, matching the Compare page", () => {
    expect(src("components/FeaturedMatchup.tsx")).not.toContain("50 is average");
    expect(src("components/FeaturedMatchup.tsx")).toContain("50 is the middle player.");
    expect(src("app/compare/page.tsx")).toContain("50 is the middle player");
  });
});

describe("plain labels (§4, §5, §7, §8)", () => {
  it("featured context: 'Compared with his usual scoring', still marked as not a selection rule", () => {
    const s = src("components/live/DailyEdition.tsx");
    expect(s).not.toContain("Scoring context:");
    expect(s).toMatch(/Compared with his usual scoring: \+.*earlier games\. It&rsquo;s extra context, not a featuring requirement\./);
  });
  it("Player Evolution names the rolling line exactly", () => {
    expect(src("components/live/PlayerEvolution.tsx")).toContain("`${n}-game average ending at each game`");
  });
  it("Shot Patterns says up front: where, how often, not how well", () => {
    const s = src("components/shooting/SeasonShootingDna.tsx");
    // owner, Dec 28 refinement: the line sits beside the percentile, under the face-off
    expect(s).toContain("Shooting percentile: compares where they shoot and how often, not how well.");
    // rendered before the method disclosure ({method} is placed last in the tab)
    expect(s.indexOf("data-pattern-method-lead")).toBeLessThan(s.lastIndexOf("{method}"));
  });
  it("the Dec 21 principle is in the permanent project rules", () => {
    expect(src("CLAUDE.md")).toContain("An effortless experience for\neveryone.");
  });
});
