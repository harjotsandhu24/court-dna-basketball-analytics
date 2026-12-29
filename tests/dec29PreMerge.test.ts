import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { fmtPct, nonzeroPct } from "@/lib/format";
import { fmtPct as zonePct } from "@/lib/shotZones";
import { sharePct } from "@/lib/shootingDna";
import { featuredTakeaway, type FeaturedStory } from "@/lib/live/derive";

// Issue 148 (owner, Dec 29 pre-merge review). Display only: data, calculations and thresholds unchanged.
const src = (p: string) => fs.readFileSync(p, "utf8");

describe("Nonzero shares never read 0%", () => {
  it("Tatum 2022-23: 5 deep threes of 1,559 shots is 0.3% in every formatter", () => {
    const v = 5 / 1559;
    expect(nonzeroPct(v)).toBe("0.3%");
    expect(sharePct(v)).toBe("0.3%");
    expect(zonePct(v)).toBe("0.3%");
    expect(fmtPct(0.0001, 1)).toBe("<0.1%");
    expect(nonzeroPct(0)).toBe("0%");
    expect(nonzeroPct(0.256)).toBe("26%");
  });
  it("shot comparisons, game shooting, career and summaries use it (no whole-number rounding of shares)", () => {
    for (const f of ["components/shooting/SeasonShootingDna.tsx", "components/live/GameShootingDna.tsx", "lib/live/whatChanged.ts", "lib/careerCallouts.ts", "lib/shotPatterns.ts", "lib/shotPatternsStory.ts"])
      expect(src(f)).toContain("nonzeroPct(");
    expect(src("components/shooting/SeasonShootingDna.tsx")).not.toContain("const pctText = (v: number) => `${Math.round(v * 100)}%`;");
  });
});

describe("Heat map legend", () => {
  it("says brighter (the fill's opacity rises with the share), never darker", () => {
    const s = src("components/shooting/PatternCourts.tsx");
    expect(s).toContain("opacity={0.08 + 0.87 * c.a}");
    expect(s).toContain("Brighter orange = more of his shots from that spot");
    expect(s).not.toContain("Darker = a larger share");
  });
});

describe("Career Explorer current-season links", () => {
  const s = src("app/career/[playerId]/page.tsx");
  it("say when a completed season opens instead", () => {
    expect(s).toContain("data-career-fell-back={fellBack}");
    expect(s).toContain("his latest completed season.");
    // A retired player gets no "yet" and no "latest completed" (owner, Dec 29).
    expect(s).toContain("games in COURT DNA. This shows ${done[done.length - 1].season_label}, his most recent season.");
    expect(s).toContain('(!wantsLive ? "retired" : liveSeasonsOn() ? "none" : "off")');
  });
  it("view pills name the season they open when it isn't the one on screen", () => {
    const v = src("components/nav/PlayerViews.tsx");
    expect(v).toContain("const other = target != null && target !== season ? seasonLabel(target) : null;");
    expect(v).toContain("data-player-view-season");
  });
  it("the season dropdown sizes to '2026-27 (so far)' instead of clipping it", () => {
    expect(s).toContain("w-auto min-w-[8.25rem]");
    expect(s).not.toContain('className="min-h-11 w-[8.25rem]');
  });
});

describe("Featured: best of the night said once", () => {
  it("a fallback pick adds no repeating tag or takeaway; a season-best fallback says only what's new", () => {
    const base = { kind: "fallback", higher: 12, pool: 2000 } as unknown as FeaturedStory;
    expect(featuredTakeaway(base)).toBe("");
    expect(featuredTakeaway({ ...base, higher: 0 } as FeaturedStory)).toBe("Also the season's best performance so far.");
    expect(src("components/live/DailyEdition.tsx")).toContain('{story.kind !== "fallback" && <p className="mt-3');
  });
});
