import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { identityFacts, isCloseMatch, type PatternFile } from "@/lib/shotPatterns";

// Issue 146 (owner, Dec 28 final visual and statistical refinement). Same calculations, thresholds and engines; these
// pin the new hierarchy and wording so they don't drift back.
const src = (p: string) => fs.readFileSync(p, "utf8");
const pattern = (season: number, id: string) => JSON.parse(src(`public/data/shot_patterns/${season}/${id}.json`)) as PatternFile;

describe("No close match: uniqueness is the discovery", () => {
  it("Harden 2018-19: his four facts are the data's, against the named group", () => {
    const f = pattern(2019, "hardeja01");
    expect(isCloseMatch(f.pct)).toBe(false);
    const { facts, tier } = identityFacts(f);
    expect(tier).toBe("standout");
    expect(facts.map((x) => [x.key, x.figure])).toEqual([["per36", "24.0"], ["unast2", "90%"], ["z_ab3", "48%"], ["z_long2", "2%"]]);
    expect(facts.map((x) => x.vs)).toEqual(["the most of any player that season", "more than 99% of players that season", "more than 93% of players that season", "fewer than 90% of players that season"]);
    expect(f.cohort).toBe(274);
  });
  it("leads with his own card, then the facts, then the nearest seasons for reference; the comparison stays available", () => {
    const s = src("components/shooting/SeasonShootingDna.tsx");
    const weak = s.slice(s.indexOf("if (weak) {"), s.indexOf("  return (\n    <div className=\"space-y-6\" data-patterns-tab data-pattern-width>"));
    expect(weak.indexOf("<WeakDiscovery")).toBeLessThan(weak.indexOf("Closest available · for reference only"));
    expect(weak).toContain("<AltCards matches={file.matches} pick={i} quiet");
    expect(weak).toContain("data-pattern-weak-compare");
    expect(weak).toContain("<Comparison me={me} m={m} />");
    expect(s).toContain("A shooting pattern of his own");
    expect(s).toContain("No close historical match");
  });
});

describe("Shooting DNA layout", () => {
  const s = src("components/shooting/SeasonShootingDna.tsx");
  it("explains the percentile beside it, with the method one tap away", () => {
    const close = s.slice(s.indexOf("<PercentileRing pct={m.pct!} weak={mWeak} />"));
    expect(close.indexOf("Shooting percentile: compares where they shoot and how often, not how well.")).toBeGreaterThan(0);
    expect(close.indexOf("How the match works")).toBeLessThan(close.indexOf("<Comparison me={me} m={m} />"));
  });
  it("keeps the phone rows and adds equal cards from tablets up; alternatives use the DNA Daily match cards", () => {
    expect(s).toContain('className="hidden gap-3 md:grid md:grid-cols-3" data-pattern-evidence-cards');
    expect(s).toContain('md:hidden">');
    expect(s).toMatch(/function AltCards[\s\S]*bandStyle\(team[\s\S]*<MatchPortrait/);
  });
  it("keeps automatic percentiles and manual VS apart", () => {
    expect(s).toContain('center={<VsRing />} story={pairHeadline(me, pf.player)} band="Your comparison · no similarity score"');
    expect(s).toContain("center={<PercentileRing pct={m.pct!} weak={mWeak} />}");
  });
});

describe("Shooting Identity: discovery first, no repeated number", () => {
  it("the discovery card leads the tab and the season facts below skip the lead's own measure", () => {
    const s = src("components/shooting/SeasonShootingDna.tsx");
    const tab = s.slice(s.indexOf("data-identity-tab"));
    expect(tab.indexOf("<ShootingDna ")).toBeLessThan(tab.indexOf("<IdentityBlock"));
    expect(s).toContain('const SAME_AS_LEAD: Partial<Record<GroupKey, IdentityKey>> = { three: "three", mid: "midall" };');
  });
  it("names the comparison group and labels field-goal points", () => {
    const v = src("components/ShootingDnaVisual.tsx");
    expect(v).toContain("data-shooting-context");
    expect(v).toContain("Made twos and threes only; free throws aren&rsquo;t counted");
  });
});

describe("DNA Daily polish", () => {
  it("Standouts say 'recorded at least', which is the count's exact predicate (every number met or exceeded)", () => {
    expect(src("lib/live/derive.ts")).toContain("for (const l of pool) if (reached.every((r) => (l[r.key] ?? -1) >= r.value)) matching++;");
    expect(src("components/live/DailyEdition.tsx")).not.toContain("this season reached {what}");
  });
  it("the arrow beside the historical team is desktop-only (it crowded the percentile on phones)", () => {
    expect(src("components/live/PlayedLike.tsx")).toContain('className="ml-1 hidden sm:inline" data-match-arrow><span className="ix-arrow');
  });
});
