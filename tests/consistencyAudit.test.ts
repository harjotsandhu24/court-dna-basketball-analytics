import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { SHOT_MATCH_PRESETS } from "../lib/showcase";
import { matchColumns, matchStory, NON_CORNER_NOTE, ZONE_SHORT } from "../lib/shotPatternsStory";
import type { PatternFile } from "../lib/shotPatterns";

/** Desktop/mobile consistency audit (owner approval, Dec 16 2026): regression checks for the approved changes. */
const ROOT = path.join(__dirname, "..");
const src = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const file = (id: string, season: number) => JSON.parse(src(`public/data/shot_patterns/${season}/${id}.json`)) as PatternFile;

describe("Shooting DNA preview: takeaways and compact columns (finding 1)", () => {
  it("uses the owner's four takeaways", () => {
    expect(SHOT_MATCH_PRESETS.map((p) => p.story)).toEqual([
      "Different positions. Similar shots.",
      "Two generations of perimeter scorers.",
      "Before the MVPs, he shot like Rondo.",
      "Two generations. Similar shots.",
    ]);
  });

  it("columns carry the same numbers as the three story cards, straight from the frozen files", () => {
    for (const p of SHOT_MATCH_PRESETS) {
      const f = file(p.a.id, p.a.season);
      const b = f.matches[0];
      const cards = matchStory(f.player, b);
      const cols = matchColumns(f.player, b);
      expect(cols.map((c) => c.key)).toEqual(["match", "often", "differ"]);
      cols.forEach((c, i) => {
        expect(c.a).toEqual(cards[i].a);
        expect(c.b).toEqual(cards[i].b);
      });
    }
  });

  it("Kobe and Booker read exactly as the owner's example", () => {
    const f = file("bryanko01", 2013);
    const cols = matchColumns(f.player, f.matches[0]);
    expect(cols.map((c) => [c.label, c.a.value, c.b.value, c.phrase])).toEqual([
      ["Mid-range", "15%", "16%", "Similar shot selection"],
      ["Shots per 36 min", "19.0", "18.9", "Nearly identical volume"],
      ["Non-corner threes*", "21%", "23%", "Booker took slightly more"],
    ]);
  });

  it("'Non-corner threes' is the site's above-the-break zone: not corner, under 30 ft, deep threes separate", () => {
    expect(ZONE_SHORT.ab3).toBe("Non-corner threes*");
    expect(NON_CORNER_NOTE).toMatch(/under 30 ft/);
    expect(NON_CORNER_NOTE).toMatch(/Deep threes \(30\+ ft\) are counted separately/);
    // The frozen build script: threes are deep at 30+ ft first, then corner (y <= 9.2 ft), and everything else is ab3.
    expect(src("scripts/build_shot_patterns.py")).toContain("np.where(t == 1, np.where(d2 >= 90000, 6, np.where(y <= CORNER_Y_MAX, 4, 5)), z)");
  });

  it("the preview no longer repeats itself", () => {
    const s = src("components/home/ShotShowcase.tsx");
    expect(s).not.toContain("Different players. Similar shots.");
    expect(s).not.toContain("How alike their shooting was");
    expect(s).toContain("data-shot-ring");
    expect(s).toContain("CourtZoom");
  });
});

describe("responsive fixes", () => {
  it("the Shot Patterns tab asks 'Who shoots like him?' once (finding 8)", () => {
    const s = src("components/shooting/SeasonShootingDna.tsx");
    expect(s.match(/Who shoots like him\?/g)?.length).toBe(1);
  });

  it("courts in Shot Patterns and Game Shooting DNA use the wider frame and enlarge on phones (finding 2)", () => {
    expect(src("components/shooting/PatternCourts.tsx")).toContain("<CourtZoom");
    expect(src("components/live/GameShootingDna.tsx")).toContain("<CourtZoom");
    expect(src("components/shooting/SeasonShootingDna.tsx")).not.toContain("max-w-[900px]");
    expect(src("components/live/GameShootingDna.tsx")).not.toContain("max-w-[820px]");
  });

  it("Build a Five preview puts its title first below 1024px (finding 3)", () => {
    expect(src("components/home/LineupShowcase.tsx")).toMatch(/max-lg:order-first" data-five-intro/);
  });

  it("Trending Players is a two-column grid on phones with both groups labelled (finding 4)", () => {
    const s = src("components/live/DailyEdition.tsx");
    expect(s).toContain("max-sm:grid-cols-2");
    expect(s).toContain(">Scoring more</h3>");
    expect(s).toContain(">Scoring less</h3>");
  });

  it("Game DNA match uses the broadcast percentile on phones (finding 5)", () => {
    const s = src("components/live/PlayedLike.tsx");
    expect(s).toContain('data-match-graphic-phone><PercentileGraphic');
    expect(s).not.toContain('size="inline"');
  });

  it("Player DNA: honors and archetype come before Playing Style below 1024px (finding 7)", () => {
    const s = src("app/player/[playerId]/[season]/page.tsx");
    expect(s).toContain("max-lg:order-1 lg:col-start-1 lg:row-start-2\" data-profile-more");
    expect(s).toContain("max-lg:order-2 sm:px-6 lg:col-start-2");
  });

  it("the player views row watches its list so the 'more' cue appears after fonts load (finding 11)", () => {
    expect(src("components/nav/PlayerViews.tsx")).toContain("ro?.observe(el.firstElementChild)");
  });

  it("box scores show the edge fade only when columns are hidden (finding 16)", () => {
    expect(src("components/live/BoxScoreTable.tsx")).toContain('<HScroll label={caption} hint={null}');
  });
});
