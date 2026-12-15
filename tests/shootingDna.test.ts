import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { decodeShots, type ShotBaseline, type ShotFile } from "@/lib/shotLocations";
import { ACCURACY_Z, MIN_COMPARE_FGA, rank, shootingDnaSummary, shootingProfile, type SeasonBenchmark } from "@/lib/shootingDna";

/**
 * Shooting DNA V1 (owner-approved Dec 14, 2026). Real shot files only; every displayed number is re-derived here from
 * the raw shots, and every comparison from the season benchmark built by scripts/build_shooting_dna_benchmarks.py.
 */
const file = (season: number, id: string): ShotFile => JSON.parse(fs.readFileSync(`public/data/shots/${season}/${id}.json`, "utf8"));
const bench = (season: number): SeasonBenchmark => JSON.parse(fs.readFileSync(`public/data/shooting_dna/${season}.json`, "utf8"));
const baselines = JSON.parse(fs.readFileSync("public/data/shot_baselines.json", "utf8"));
const league = (season: number): ShotBaseline => baselines.seasons[String(season)].shots;
const label = (season: number) => `${season - 1}-${String(season).slice(2)}`;
const summary = (season: number, id: string, opts: { trusted?: number | null } = {}) => {
  const f = file(season, id);
  return shootingDnaSummary({ shots: decodeShots(f), seasonLabel: label(season), trustedFga: opts.trusted === undefined ? (f as unknown as { trusted_fga: number }).trusted_fga : opts.trusted, bench: bench(season), league: league(season) });
};

export const CASES: Array<[string, number, string]> = [
  ["curryst01", 2016, "Curry"], ["lillada01", 2020, "Lillard"], ["duranke01", 2014, "Durant"], ["derozde01", 2017, "DeRozan"],
  ["antetgi01", 2020, "Giannis"], ["onealsh01", 2000, "Shaq"], ["jamesle01", 2013, "LeBron"],
];

describe("Shooting DNA: counts", () => {
  it("puts every shot in exactly one group and one zone (no double counting)", () => {
    for (const [id, season] of CASES) {
      const p = shootingProfile(decodeShots(file(season, id)));
      const g = p.groups.close.attempts + p.groups.mid.attempts + p.groups.three.attempts;
      const z = Object.values(p.zones).reduce((a, v) => a + v.attempts, 0);
      expect(g).toBe(p.n);
      expect(z).toBe(p.n);
      expect(p.groups.three.attempts).toBe(p.threes);
      expect(p.corner).toBeLessThanOrEqual(p.zones.x3p.attempts); // a corner three is never 30+ ft
    }
  });
  it("matches the season benchmark the builder wrote for the same player-season", () => {
    const p = shootingProfile(decodeShots(file(2017, "derozde01")));
    const b = bench(2017);
    expect(b.mid).toContain(Math.round((p.groups.mid.attempts / p.n) * 1e4) / 1e4);
    expect(b.players).toBeGreaterThan(150);
  });
  it("ranks against the same season with strict comparisons", () => {
    expect(rank([0.1, 0.2, 0.2, 0.3], 0.2)).toEqual({ below: 25, above: 25 });
  });
});

describe("Shooting DNA: representative seasons", () => {
  const s = Object.fromEntries(CASES.map(([id, season, who]) => [who, summary(season, id)]));
  it("Curry 2015-16: a three-point shooter, accurate at the rim", () => {
    expect(s.Curry.status).toBe("ok");
    expect(s.Curry.headline).toMatch(/^Three-point shooter: 55% of his shots were three-pointers, a higher share than 9\d% of 2015-16 players with 300\+ shots\.$/);
  });
  it("DeRozan 2016-17: a mid-range shooter, accurate from 10-16 ft", () => {
    expect(s.DeRozan.headline).toMatch(/^Mid-range shooter: 55% of his shots came from mid-range \(10 ft to the 3-point line\), a higher share than 9\d% of 2016-17 players with 300\+ shots\.$/);
    expect(s.DeRozan.observations.find((o) => o.kind === "accuracy")?.text).toBe("49.3% from 10–16 ft on 365 attempts; the league made 41.2% from there in 2016-17.");
  });
  it("Lillard 2019-20: few corner threes", () => {
    expect(s.Lillard.observations.find((o) => o.kind === "threes")?.text).toMatch(/^4% of his threes came from the corners \(\d+ of \d+\), a lower share than 9\d% of 2019-20 players with 50\+ threes\.$/);
  });
  it("Giannis 2019-20 and Shaq 1999-2000: close to the basket", () => {
    // 64% within 10 ft is the 86th percentile: high, but under the 90th, so it isn't called unusual
    expect(s.Giannis.headline).toBe("64% of his shots came within 10 ft of the basket, his most common shot area; none of his shot areas is unusual for 2019-20.");
    expect(s.Giannis.observations.find((o) => o.kind === "scoring")?.text).toBe("73% of his field-goal points came within 10 ft of the basket (1,066 of 1,459; free throws not included).");
    expect(s.Shaq.headline).toMatch(/^Lives close to the basket: 91% of his shots came within 10 ft of the basket, a higher share than 9\d%/);
  });
  it("LeBron 2012-13: no shot area unusual", () => {
    expect(s.LeBron.headline).toBe("51% of his shots came within 10 ft of the basket, his most common shot area; none of his shot areas is unusual for 2012-13.");
  });
  it("never states 100%: he is part of the comparison group", () => {
    const d = summary(2025, "derozde01");
    expect(d.headline).toMatch(/a higher share than 99% of 2024-25/);
  });
  it("leaves 30+ ft threes out of accuracy notes (heaves can't be separated)", () => {
    for (const [id, season] of CASES) expect(summary(season, id).observations.find((o) => o.kind === "accuracy")?.zones[0]).not.toBe("x3d");
  });
  it("every accuracy note clears 2.5 standard errors on 75+ attempts, and is positive", () => {
    for (const [id, season] of CASES) {
      const p = shootingProfile(decodeShots(file(season, id)));
      const o = summary(season, id).observations.find((x) => x.kind === "accuracy");
      if (!o) continue;
      const z = o.zones[0];
      const { attempts: a, makes: m } = p.zones[z];
      const lg = league(season).zones[z].fg_pct!;
      expect(a).toBeGreaterThanOrEqual(75);
      expect((m / a - lg) / Math.sqrt((lg * (1 - lg)) / a)).toBeGreaterThanOrEqual(ACCURACY_Z);
    }
  });
  it("keeps 2-4 observations and never states defense, difficulty or intent", () => {
    for (const x of Object.values(s)) {
      expect(x.observations.length).toBeGreaterThanOrEqual(2);
      expect(x.observations.length).toBeLessThanOrEqual(4);
      for (const t of [x.headline, ...x.observations.map((o) => o.text)]) expect(t).not.toMatch(/contest|difficult|tough|defen|pressure|wants|prefers|likes|loves|elite|best/i);
    }
  });
});

describe("Shooting DNA: safeguards", () => {
  it("gives no summary under 100 located shots", () => {
    const small = fs.readdirSync("public/data/shots/2016").map((f) => f.replace(".json", "")).find((id) => id !== "manifest" && file(2016, id).attempts < 100)!;
    const x = summary(2016, small);
    expect(x.status).toBe("too_few");
    expect(x.observations).toHaveLength(0);
  });
  it("shows where the shots come from but no comparisons between 100 and 299 located shots", () => {
    const mid = fs.readdirSync("public/data/shots/2016").map((f) => f.replace(".json", "")).find((id) => id !== "manifest" && file(2016, id).attempts >= 150 && file(2016, id).attempts < MIN_COMPARE_FGA)!;
    const x = summary(2016, mid);
    expect(x.status).toBe("limited");
    expect(x.observations.every((o) => o.kind === "selection" || o.kind === "scoring")).toBe(true);
    expect(x.withheld.join(" ")).toMatch(/need 300\+ located shots/);
  });
  it("discloses a shot-file gap, and withholds comparisons past a 2% gap", () => {
    const f = file(2017, "mbahalu01"); // 368 located of 378 (2.6%)
    const x = summary(2017, "mbahalu01");
    expect(f.attempts).toBe(368);
    expect(x.coverageNote).toMatch(/recorded for 368 of his 378 field-goal attempts \(10 without a location\)/);
    expect(x.status).toBe("limited");
    const near = summary(2016, "curryst01"); // 1,596 of 1,598
    expect(near.coverageNote).toMatch(/1,596 of his 1,598/);
    expect(near.status).toBe("ok");
  });
});
