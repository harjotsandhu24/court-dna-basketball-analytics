import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { identityFacts, identityLead, type PatternFile } from "@/lib/shotPatterns";
import { sharePct } from "@/lib/shootingDna";

// Issue 147 (owner, Dec 29 final polish). Same engines, ranks and thresholds.
const src = (p: string) => fs.readFileSync(p, "utf8");
const pattern = (season: number, id: string) => JSON.parse(src(`public/data/shot_patterns/${season}/${id}.json`)) as PatternFile;

describe("Shooting Identity: a season extreme leads", () => {
  it("Harden 2018-19 leads with 24.0 shots per 36, the untied most of the 274 players", () => {
    const l = identityLead(pattern(2019, "hardeja01"), "2018-19")!;
    expect(l).toMatchObject({ key: "per36", title: "He led the season in shot volume", figure: "24.0", caption: "shots per 36 minutes" });
    expect(l.context).toBe("The most among the 274 players with 300+ recorded shots in 2018-19.");
  });
  it("only an untied high-end season leader qualifies: never a low extreme, never a tie", () => {
    const f = pattern(2019, "hardeja01");
    const tied: PatternFile = { ...f, identity: { ...f.identity, per36: [24, 272, 0, 274] } };
    expect(identityLead(tied, "2018-19")?.key).not.toBe("per36");
    const low = { ...f, identity: { per36: [5, 0, 273, 274] } } as unknown as PatternFile;
    expect(identityLead(low, "2018-19")).toBeNull();
  });
  it("is rare across the data (an extreme, not a default)", () => {
    let n = 0, total = 0;
    for (const s of fs.readdirSync("public/data/shot_patterns").filter((x) => /^\d{4}$/.test(x))) for (const id of fs.readdirSync(`public/data/shot_patterns/${s}`)) {
      total++; if (identityLead(JSON.parse(src(`public/data/shot_patterns/${s}/${id}`)) as PatternFile, s)) n++;
    }
    expect(n / total).toBeLessThan(0.05);
  });
  it("the accuracy note stays as supporting evidence, and the leading measure isn't repeated below", () => {
    const v = src("components/ShootingDnaVisual.tsx");
    expect(v).toContain('{over && lead?.type === "accuracy" && (');
    expect(v).toContain('data-shooting-support="accuracy"');
    expect(src("components/shooting/SeasonShootingDna.tsx")).toContain("f.key !== skipKey");
  });
});

describe("Count-aware fact grid", () => {
  const s = src("components/shooting/SeasonShootingDna.tsx");
  it("three facts take three columns on wide screens; an odd last card spans the row on narrower ones", () => {
    expect(s).toContain('${n === 3 ? "lg:grid-cols-3" : ""}');
    expect(s).toContain("const wide = n % 2 === 1 && i === n - 1;");
    expect(s).toMatch(/col-span-2 grid grid-cols-\[5\.75rem_minmax\(0,1fr\)\][^`]*\$\{n === 3 \? "lg:col-span-1"/);
  });
  it("Caldwell-Pope 2022-23 has three findings (no fourth is invented)", () => {
    expect(identityFacts(pattern(2023, "caldwke01")).facts).toHaveLength(3);
  });
});

describe("No close match: the headline follows the evidence", () => {
  const s = src("components/shooting/SeasonShootingDna.tsx");
  it("three states, and the 'none' state claims no rarity", () => {
    expect(s).toContain('{tier === "standout" ? "A shooting pattern of his own" : tier === "tendency" ? "His clearest shooting tendencies" : "No close historical match"}');
    expect(s).not.toContain("it is the combination that is rare");
    expect(identityFacts(pattern(2000, "lafrera01")).tier).toBe("none");
    expect(identityFacts(pattern(2017, "dellama01")).tier).toBe("tendency");
  });
  it("phones: closest reference first, then the comparison, then the other reference seasons", () => {
    const weak = s.slice(s.indexOf("if (weak) {"), s.indexOf("{method}", s.indexOf("if (weak) {")));
    expect(weak.indexOf("firstOnlyOnPhone")).toBeLessThan(weak.indexOf("data-pattern-weak-compare"));
    expect(weak.indexOf("data-pattern-weak-compare")).toBeLessThan(weak.indexOf("Other reference seasons"));
  });
});

describe("Small details", () => {
  it("small nonzero shares keep a decimal (Shaq 1999-00 threes)", () => {
    expect(sharePct(0.001)).toBe("0.1%");
    expect(sharePct(0.0002)).toBe("<0.1%");
    expect(sharePct(0)).toBe("0%");
    expect(sharePct(0.123)).toBe("12%");
  });
  it("court captions wrap instead of truncating; season and team stay together on alternative cards", () => {
    expect(src("components/shooting/PatternCourts.tsx")).not.toMatch(/block truncate text-\[13px\]/);
    expect(src("components/shooting/SeasonShootingDna.tsx")).toContain('<span className="whitespace-nowrap">{labelOf(x.season)}</span><span className="whitespace-nowrap">· {team}</span>');
  });
  it("the percentile line states the calibration: closer than N% of players are to their own next season", () => {
    expect(src("components/shooting/SeasonShootingDna.tsx")).toContain("Shooting percentile: these two seasons are closer than {Math.round(m.pct!)}% of players are to their own next season.");
    expect(src("scripts/build_shot_patterns.py")).toContain("shooting percentile: 100 x (1 - F(d)), F = the distribution of each tuning player's distance to his own adjacent");
  });
});
