import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { ARCHETYPE_HIGH, ARCHETYPE_MID, explainArchetype, shownAgainst } from "@/lib/archetypeRules";
import { archetypeContext, baselineFor, buildTimeline, vsBaseline } from "@/lib/careerTimeline";
import type { BasicSeason, PlayerSeasonRecord, PlayersIndex, SeasonBenchmarks } from "@/lib/types";

const read = <T,>(p: string) => JSON.parse(readFileSync(p, "utf8")) as T;
const career = (id: string) => read<PlayerSeasonRecord[]>(`public/data/career/${id}.json`);
const basic = (id: string) => (existsSync(`public/data/career_basic/${id}.json`) ? read<BasicSeason[]>(`public/data/career_basic/${id}.json`) : []);
const bm = read<SeasonBenchmarks>("public/data/season_benchmarks.json");

describe("archetype explanations replay the pipeline's rules (analysis/step4_archetypes.py)", () => {
  it("thresholds match analysis/config.py", () => {
    const cfg = readFileSync("analysis/config.py", "utf8");
    expect(cfg).toMatch(new RegExp(`ARCHETYPE_HIGH = ${ARCHETYPE_HIGH}\\b`));
    expect(cfg).toMatch(new RegExp(`ARCHETYPE_MID = ${ARCHETYPE_MID}\\b`));
  });
  it("every season on record (all 30 seasons): the rule that matches is the stored archetype", () => {
    let n = 0;
    const bad: string[] = [];
    for (let s = 1997; s <= 2026; s++) {
      for (const r of read<PlayerSeasonRecord[]>(`public/data/seasons/${s}.json`)) {
        n++;
        const e = explainArchetype(r.traits, r.pos_group, r.archetype);
        if (!e.reproduced) bad.push(`${r.player} ${s}: ${r.archetype}`);
        if (e.rule) for (const c of e.evidence) expect(c.met).toBe(true);
      }
    }
    expect(n).toBeGreaterThan(11000);
    expect(bad).toEqual([]);
  });
  it("Curry 2015-16 is a Primary Creator because Playmaking and Scoring are both 75th+", () => {
    const r = career("curryst01").find((x) => x.season === 2016)!;
    const e = explainArchetype(r.traits, r.pos_group, r.archetype);
    expect(e.rule!.archetype).toBe("Primary Creator");
    expect(e.evidence.map((c) => c.dim).sort()).toEqual(["Playmaking", "Scoring"]);
  });
  it("a value is never shown on the wrong side of a threshold by rounding", () => {
    expect(shownAgainst(74.6, 75)).toBe(74.6);
    expect(shownAgainst(75.4, 75)).toBe(75);
    expect(shownAgainst(54.5, 55)).toBe(54.5);
    expect(shownAgainst(80.2, 75)).toBe(80);
  });
});

describe("archetype context: what changed from his previous season", () => {
  it("LeBron 2012-13: Interior Scorer because he was listed as a big (the big rules come first)", () => {
    const c = career("jamesle01");
    const i = c.findIndex((r) => r.season === 2013);
    const ctx = archetypeContext(c[i - 1], c[i])!;
    expect(ctx.same).toBe(false);
    expect(ctx.fromArchetype).toBe("Primary Creator");
    expect(ctx.reasons[0]).toMatch(/Listed as a big this season/);
  });
  it("Curry 2010-11: Balanced Guard → Primary Creator, with the rule inputs that crossed 75", () => {
    const c = career("curryst01");
    const ctx = archetypeContext(c[0], c[1])!;
    expect(ctx.same).toBe(false);
    expect(ctx.reasons.length).toBeGreaterThan(0);
    for (const r of ctx.reasons) expect(r).toMatch(/the rule needs 75th or higher/);
  });
  it("same archetype says so; a first season has no context", () => {
    const c = career("onealsh01");
    expect(archetypeContext(c[0], c[1])!.same).toBe(true);
    expect(archetypeContext(null, c[0])).toBeNull();
  });
});

describe("the season scoring baseline is recomputed from the site's own records", () => {
  it("every season 1996-97 to 2025-26: AVERAGE (arithmetic mean) PPG of players with 500+ minutes and 20+ games, not the median", () => {
    for (let s = 1997; s <= 2026; s++) {
      const pts = read<PlayerSeasonRecord[]>(`public/data/seasons/${s}.json`).filter((r) => (r.mp ?? 0) >= 500 && (r.g ?? 0) >= 20 && r.basic.pts != null).map((r) => r.basic.pts!).sort((a, b) => a - b);
      const mean = pts.reduce((x, y) => x + y, 0) / pts.length;
      const median = pts.length % 2 ? pts[(pts.length - 1) / 2] : (pts[pts.length / 2 - 1] + pts[pts.length / 2]) / 2;
      expect(bm[String(s)].n).toBe(pts.length);
      expect(bm[String(s)].mean_ppg_exact).toBeCloseTo(mean, 5);
      expect(bm[String(s)].mean_ppg).toBe(Math.round(mean * 10 + 1e-9) / 10);
      expect(Math.abs(bm[String(s)].mean_ppg_exact - median)).toBeGreaterThan(0.05);
      expect("median_ppg" in bm[String(s)]).toBe(false);
      expect(pts.length).toBeGreaterThanOrEqual(200);
    }
  });
  it("Curry 2015-16: 30.1 vs the 10.2 average is 19.9 above", () => {
    const b = baselineFor(bm, 2016)!;
    expect(b.ppg).toBe(10.2);
    expect(vsBaseline(30.1, b.ppg)).toEqual({ diff: 19.9, words: "19.9 above" });
    expect(vsBaseline(8.8, 8.8).words).toBe("level with");
    expect(baselineFor(null, 2016)).toBeNull();
  });
});

describe("seasons he played under the analytics floor (Curry 2019-20)", () => {
  const idx = read<PlayersIndex>("public/data/players_index.json");
  it("Curry's timeline has 17 seasons: 2019-20 is in, box score only", () => {
    const t = buildTimeline(career("curryst01"), basic("curryst01"));
    expect(t).toHaveLength(17);
    const s = t.find((x) => x.season === 2020)!;
    expect(s.rec).toBeNull();
    expect(s.basic!.g).toBe(5);
    expect(s.pts).toBe(20.8);
  });
  it("Jordan's 1998-2001 retirement and Rose's 2012-13 (no games) stay gaps", () => {
    expect(buildTimeline(career("jordami01"), basic("jordami01")).map((x) => x.season)).toEqual([1997, 1998, 2002, 2003]);
    expect(buildTimeline(career("rosede01"), basic("rosede01")).some((x) => x.season === 2013)).toBe(false);
  });
  it("basic seasons never duplicate an analytics season and stay inside 1996-97 to 2025-26", () => {
    const ids = read<string[]>("public/data/career_basic/index.json");
    for (const id of ids) {
      const own = new Set(idx[id].seasons);
      for (const b of basic(id)) {
        expect(own.has(b.season)).toBe(false);
        expect(b.season).toBeGreaterThanOrEqual(1997);
        expect(b.season).toBeLessThanOrEqual(2026);
        expect(b.coverage).toBe("basic");
      }
    }
  });
});
