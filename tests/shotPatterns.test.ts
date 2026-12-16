import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  accuracyRows, evolutionChanges, evolutionSeries, explainMatch, identityFacts, isCloseMatch, NO_CLOSE_LONG, patternBand,
  zoneCounts7, type EvolutionFile, type PatternFile,
} from "@/lib/shotPatterns";
import { decodeShots } from "@/lib/shotLocations";

const ROOT = path.join(__dirname, "..");
const read = <T,>(p: string): T => JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/shot_patterns", p), "utf8"));
const file = (season: number, id: string) => read<PatternFile>(`${season}/${id}.json`);

describe("Shot Patterns: the frozen Phase B method, reproduced", () => {
  it("rebuilds the Phase B pool, tuning pairs and percentiles", () => {
    const meta = read<{ pool: number; tuning_pairs: number; volume_weight: number; grid_alpha: number; quantiles: number[] }>("meta.json");
    expect(meta.pool).toBe(8990);
    expect(meta.volume_weight).toBe(0.35);
    expect(meta.grid_alpha).toBe(0.2);
    expect(meta.quantiles).toHaveLength(101);
  });
  it.each([
    ["thompkl01", 2016, "hieldbu01", 2019, 70.8],
    ["hardeja01", 2019, "maxeyty01", 2025, 44.0],
    ["curryst01", 2016, "portemi01", 2026, 53.6],
    ["lillada01", 2020, "wembavi01", 2025, 26.0],
    ["antetgi01", 2020, "collijo01", 2020, 18.2],
    ["onealsh01", 2000, "bogutan01", 2010, 65.2],
    ["jokicni01", 2024, "sengual01", 2024, 85.3],
    ["bryanko01", 2006, "mcgratr01", 2006, 70.8],
    ["duranke01", 2014, "irvinky01", 2013, 80.2],
  ])("%s %i: closest %s %i at the %f percentile (the reviewed Phase B results)", (id, season, mid, ms, pct) => {
    const f = file(season, id);
    expect(f.matches[0].id).toBe(mid);
    expect(f.matches[0].season).toBe(ms);
    expect(f.pct).toBeCloseTo(pct, 1);
  });
  it("never matches a player with himself, and names three different players", () => {
    for (const [id, s] of [["jokicni01", 2024], ["jordami01", 1997], ["lopezbr01", 2019]] as const) {
      const f = file(s, id);
      const ids = f.matches.map((m) => m.id);
      expect(ids).not.toContain(id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(f.matches[1].pct!).toBeLessThanOrEqual(f.matches[0].pct!);
    }
  });
  it("keeps the provisional bands (90 / 75 / 50) and the no-close-match wording", () => {
    expect(patternBand(95)).toBe("Very similar shot pattern");
    expect(patternBand(80)).toBe("Similar shot pattern");
    expect(patternBand(70.8)).toBe("Loosely similar shot pattern");
    expect(patternBand(44)).toBeNull();
    expect(isCloseMatch(49.9)).toBe(false);
    expect(NO_CLOSE_LONG).toBe("No close shooting-pattern match among qualified seasons in COURT DNA");
  });
  it("only qualified seasons with 300+ located shots get a match file", () => {
    expect(fs.existsSync(path.join(ROOT, "public/data/shot_patterns/2014/lopezbr01.json"))).toBe(false); // 229 shots
    expect(file(2016, "thompkl01").player.n).toBe(1386);
  });
  it("counts each player's zones from his shot file with the site's zones and corner rule", () => {
    const f = file(2016, "thompkl01");
    const shots = decodeShots(JSON.parse(fs.readFileSync(path.join(ROOT, "public/data/shots/2016/thompkl01.json"), "utf8")));
    expect(zoneCounts7(shots)).toEqual({ z: f.player.z, m: f.player.m });
  });
});

describe("Shot Patterns: explanations", () => {
  it("Thompson 2015-16 and Hield 2018-19: shared above-the-break threes, same volume", () => {
    const f = file(2016, "thompkl01");
    const e = explainMatch(f.player, f.matches[0]);
    expect(e.match[0]).toBe("Both took far more of their shots as above-the-break threes than most players: 34% and 38%, when their leagues took 21% and 27%.");
    expect(e.volume).toBe("Same volume: 18.7 shots per 36 minutes each.");
    expect(e.differ.join(" ")).not.toMatch(/assist|plays like|skill/i);
  });
  it("Harden 2018-19: a volume gap is said in words", () => {
    const f = file(2019, "hardeja01");
    expect(explainMatch(f.player, f.matches[0]).volume).toBe("Harden shot more often: 24.0 shots per 36 minutes to Maxey's 20.0.");
  });
  it("Curry 2015-16: suffixes are not used as names (Porter Jr.)", () => {
    const f = file(2016, "curryst01");
    const e = explainMatch(f.player, f.matches[0]);
    expect([...e.match, ...e.differ, e.volume].join(" ")).not.toMatch(/\bJr\b/);
  });
  it("accuracy rows need 75+ attempts in the zone for both players", () => {
    const f = file(2016, "thompkl01");
    const rows = accuracyRows(f.player, f.matches[0]);
    expect(rows.map((r) => r.zone)).not.toContain("deep3");
    for (const r of rows) expect(Math.min(r.na, r.nb)).toBeGreaterThanOrEqual(75);
  });
});

describe("Shooting Identity", () => {
  it("Harden 2018-19: volume, above-the-break threes and unassisted twos stand out", () => {
    const { facts, tier } = identityFacts(file(2019, "hardeja01"));
    expect(tier).toBe("standout");
    const keys = facts.map((x) => x.key);
    expect(keys).toContain("per36");
    expect(keys).toContain("unast2");
    expect(facts.find((x) => x.key === "per36")!.caption).toBe("shots per 36 minutes, the most of any player that season");
    expect(facts.find((x) => x.key === "unast2")!.caption).toMatch(/of his made twos were unassisted, .*\(Basketball-Reference\)$/);
  });
  it("never claims more than the data: no 'NBA history', no isolation or catch-and-shoot wording", () => {
    for (const [id, s] of [["curryst01", 2016], ["lillada01", 2020], ["antetgi01", 2020], ["derozde01", 2017], ["nowitdi01", 2007]] as const) {
      const t = identityFacts(file(s, id)).facts.map((x) => x.caption).join(" ");
      expect(t).not.toMatch(/history|isolation|catch-and-shoot|self-created|elite/i);
    }
  });
  it("at most one fact per kind of shot and four in all", () => {
    const { facts } = identityFacts(file(2016, "curryst01"));
    expect(facts.length).toBeLessThanOrEqual(4);
    const threeKinds = facts.filter((x) => ["z_ab3", "z_corner3", "three"].includes(x.key));
    expect(threeKinds.length).toBeLessThanOrEqual(1);
  });
});

describe("Shooting Evolution", () => {
  const lopez = read<EvolutionFile>("players/lopezbr01.json");
  it("lists every season, including low-sample and box-score-only ones", () => {
    const pts = evolutionSeries(lopez, "three");
    expect(pts.map((p) => p.season)).toEqual([2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    expect(pts.find((p) => p.season === 2012)!.note).toBe("basic");
    // 17 and 13 games: shown with their values, labelled limited, never used to call a change
    expect(pts.find((p) => p.season === 2014)!).toMatchObject({ note: "few", n: 229, g: 17 });
    expect(pts.find((p) => p.season === 2022)!).toMatchObject({ note: "few", n: 131, g: 13 });
    expect(pts.find((p) => p.season === 2014)!.value).toBeCloseTo(1 / 229, 6);
  });
  it("names Brook Lopez's move out to the three-point line", () => {
    const c = evolutionChanges(evolutionSeries(lopez, "three"), "three");
    expect(c[0].text).toBe("2015-16 to 2016-17: his three-point share rose from 1% to 33% of his shots.");
  });
  it("does not call noise a change", () => {
    const c = evolutionChanges(evolutionSeries(read<EvolutionFile>("players/thompkl01.json"), "rim"), "rim");
    for (const x of c) expect(x.z).toBeGreaterThanOrEqual(3);
  });
});
