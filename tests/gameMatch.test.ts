import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import poolJson from "../lib/gameMatch/pool.json";
import { candidatesFrom, gameProfile, matchGame, reasons, distance, possessions, ELIGIBILITY, GAME_FEATURES, MAX_DISTANCE, type Box, type Pool } from "../lib/gameMatch/model";

const pool = poolJson as unknown as Pool;
const cands = candidatesFrom(pool);
const box = (o: Partial<Box>): Box => ({ min: 36, pts: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, reb: 0, ast: 0, tov: 0, stl: 0, blk: 0, ...o });
// A typical team and opponent line (team minutes are player-minutes: 5 x 48).
const team = box({ min: 240, pts: 114, fgm: 42, fga: 88, fg3m: 13, fg3a: 36, ftm: 17, fta: 22, oreb: 10, dreb: 34, reb: 44, ast: 26, tov: 13, stl: 8, blk: 5 });
const opp = box({ min: 240, pts: 108, fgm: 40, fga: 89, fg3m: 12, fg3a: 35, ftm: 16, fta: 21, oreb: 11, dreb: 33, reb: 44, ast: 24, tov: 14, stl: 7, blk: 4 });
const shooter = box({ min: 35, pts: 34, fgm: 11, fga: 22, fg3m: 8, fg3a: 15, ftm: 4, fta: 4, oreb: 0, dreb: 4, reb: 4, ast: 5, tov: 2, stl: 1, blk: 0 });
const big = box({ min: 33, pts: 22, fgm: 10, fga: 14, fg3m: 0, fg3a: 0, ftm: 2, fta: 5, oreb: 6, dreb: 10, reb: 16, ast: 2, tov: 2, stl: 1, blk: 4 });

describe("Daily DNA Match model (game-to-season)", () => {
  it("pool is the verified qualified historical set with the 12 raw features", () => {
    expect(pool.rows.length).toBe(10121);
    expect(cands.length).toBe(10121);
    const v = (poolJson as unknown as { verification: { p99_abs_dz: number } }).verification;
    expect(v.p99_abs_dz).toBeLessThanOrEqual(0.02);
  });

  it("possessions use Basketball-Reference's two-sided estimate", () => {
    expect(possessions(team, opp)).toBeGreaterThan(95);
    expect(possessions(team, opp)).toBeLessThan(105);
  });

  it("computes the game features with the shared definitions", () => {
    const p = gameProfile({ player: shooter, team, opp }, pool);
    expect(p.eligible).toBe(true);
    if (!p.eligible) return;
    expect(p.raw.ts_percent).toBeCloseTo(34 / (2 * (22 + 0.44 * 4)), 6);
    expect(p.raw.percent_fga_from_x3p_range).toBeCloseTo(15 / 22, 6);
    expect(p.raw.f_tr).toBeCloseTo(4 / 22, 6);
    expect(p.raw.tov_percent).toBeCloseTo((100 * 2) / (22 + 0.44 * 4 + 2), 6);
    expect(p.weight.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });

  it("refuses small samples instead of forcing a match", () => {
    expect(gameProfile({ player: box({ min: ELIGIBILITY.minMinutes - 1, pts: 10, fga: 10, fgm: 5 }), team, opp }, pool)).toMatchObject({ eligible: false, reason: "minutes" });
    expect(gameProfile({ player: box({ min: 30, pts: 4, fga: 2, fgm: 2 }), team, opp }, pool)).toMatchObject({ eligible: false });
    // zero denominators in the team context
    expect(gameProfile({ player: shooter, team: { ...team, min: 0 }, opp }, pool)).toMatchObject({ eligible: false, reason: "team_context" });
  });

  it("is deterministic and excludes the game's own player", () => {
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const a = matchGame(p, cands);
    const b = matchGame(p, [...cands].reverse());
    expect(a.matches.map((m) => `${m.candidate.playerId}_${m.candidate.season}`)).toEqual(b.matches.map((m) => `${m.candidate.playerId}_${m.candidate.season}`));
    const top = a.matches[0].candidate.playerId;
    expect(matchGame(p, cands, { excludePlayerId: top }).matches.every((m) => m.candidate.playerId !== top)).toBe(true);
  });

  it("matches style, not just points: a 3-point shooter's game finds high three-share seasons, a big's game finds rebounders", () => {
    const k3 = GAME_FEATURES.indexOf("percent_fga_from_x3p_range");
    const kr = GAME_FEATURES.indexOf("trb_percent");
    const ps = gameProfile({ player: shooter, team, opp }, pool);
    const pb = gameProfile({ player: big, team, opp }, pool);
    if (!ps.eligible || !pb.eligible) throw new Error();
    for (const m of matchGame(ps, cands).matches) expect(m.candidate.z[k3]).toBeGreaterThan(0.5);
    for (const m of matchGame(pb, cands).matches) {
      expect(m.candidate.z[kr]).toBeGreaterThan(0.5);
      expect(m.candidate.z[k3]).toBeLessThan(0);
    }
  });

  it("ranked alternatives (gsr-2): up to three distinct players inside the quality bound; the old near-tie rule still available", () => {
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const r = matchGame(p, cands, { altZ: 0, nearTie: true });
    expect(r.matches.length).toBe(1);
    const ranked = matchGame(p, cands);
    for (const m of ranked.matches) expect(m.distance).toBeLessThanOrEqual(MAX_DISTANCE);
    const wide = matchGame(p, cands, { altZ: 1e9 });
    expect(wide.matches.length).toBe(3);
    expect(new Set(wide.matches.map((m) => m.candidate.playerId)).size).toBe(3);
    for (const m of wide.matches) expect(m.distance).toBeCloseTo(distance(p, m.candidate), 9);
    // alternatives must also be within the top 5% of all seasons
    for (const m of wide.matches) expect(m.rank).toBeLessThanOrEqual(Math.ceil(r.pool * 0.05));
  });

  it("never shows an implausibly distant season, even as the only option", () => {
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const k3 = GAME_FEATURES.indexOf("percent_fga_from_x3p_range");
    const kr = GAME_FEATURES.indexOf("trb_percent");
    // Only non-shooting, high-rebounding big men available: none is a plausible source of a 15-three-attempt game.
    const bigs = cands.filter((c) => c.z[k3] < -1.2 && c.z[kr] > 1.5);
    expect(bigs.length).toBeGreaterThan(50);
    expect(matchGame(p, bigs).matches).toEqual([]);
  });

  it("still reports the nearest season (rank 1 of the same ordering) when none qualifies, and never changes matches", () => {
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const k3 = GAME_FEATURES.indexOf("percent_fga_from_x3p_range");
    const kr = GAME_FEATURES.indexOf("trb_percent");
    const bigs = cands.filter((c) => c.z[k3] < -1.2 && c.z[kr] > 1.5);
    const r = matchGame(p, bigs);
    expect(r.matches).toEqual([]);
    const best = [...bigs].sort((a, b) => distance(p, a) - distance(p, b))[0];
    expect(r.nearest!.candidate).toBe(best);
    expect(r.nearest!.distance).toBeGreaterThan(MAX_DISTANCE);
    // With qualifying matches the nearest is simply the primary match.
    const ok = matchGame(p, cands);
    expect(ok.nearest!.candidate).toBe(ok.matches[0].candidate);
  });

  it("reasons come only from shared standout features", () => {
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const top = matchGame(p, cands).matches[0].candidate;
    const rs = reasons(p, top);
    expect(rs.length).toBeGreaterThan(0);
    expect(rs.length).toBeLessThanOrEqual(2);
    expect(rs.join(" ")).toMatch(/three-point|scoring|efficient|plays|free-throw|similar/i);
  });

  it("does not modify the historical Style Match data", () => {
    // The model only reads its own pool; the Style Match pool and config files are untouched by this feature.
    const sp = fs.readFileSync(path.join(__dirname, "..", "public", "data", "similarity_pool.json"), "utf8");
    expect(JSON.parse(sp).length).toBe(10121);
  });
});

describe("Style Resemblance (gsr-2)", () => {
  it("is a monotone 0-99 transform of the distance: closer is higher, ranking unchanged", async () => {
    const { styleResemblance, MAX_DISTANCE: B } = await import("../lib/gameMatch/model");
    const ds = [0.5, 2, 4, 6, 8, B, 12, 40];
    const rs = ds.map((d) => styleResemblance(d)!);
    for (let i = 1; i < rs.length; i++) expect(rs[i]).toBeLessThanOrEqual(rs[i - 1]);
    expect(rs[0]).toBe(99);
    expect(rs[rs.length - 1]).toBe(0);
    // the own-season median distance maps to 50 (gsr-8 table)
    expect(styleResemblance(9.1799)).toBe(50);
    // the quality bound sits at the 52nd percentile (gsr-8), the "fair" floor in strength.ts
    const { QUALITY_MIN } = await import("../lib/gameMatch/strength");
    expect(styleResemblance(B)).toBe(QUALITY_MIN);
  });
  it("was validated on held-out games: own-season scores spread evenly (each decile 8-12%, KS within the 95% limit)", async () => {
    const cal = (await import("../lib/gameMatch/calibration.json")).default as unknown as { resemblance: { validation: { checkDeciles: number[]; ksMaxDeviation: number; ks95Critical: number } } };
    const v = cal.resemblance.validation;
    for (const d of v.checkDeciles) { expect(d).toBeGreaterThan(0.08); expect(d).toBeLessThan(0.12); }
    // gsr-8: 4,985 held-out games; the table is within 2 percentage points everywhere (at the 95% KS limit, not past it)
    expect(v.ksMaxDeviation).toBeLessThanOrEqual(v.ks95Critical);
    expect(v.ksMaxDeviation).toBeLessThan(0.02);
  });
});

describe("similarities and differences", () => {
  it("similarities are the closest features (within 0.75 SE and 0.75 SD), differences clearly apart on the era scale or in plain numbers, with the higher player named", async () => {
    const { explain, EXPLAIN_DIFFERENT_REL, EXPLAIN_MEANINGFUL } = await import("../lib/gameMatch/model");
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    for (const m of matchGame(p, cands).matches) {
      const c = m.candidate;
      const e = explain(p, c, { game: "Shooter", season: "Hist" });
      expect(e.similarities.length).toBeLessThanOrEqual(3);
      expect(e.differences.length).toBeLessThanOrEqual(2);
      for (const s of e.similarities) {
        const k = GAME_FEATURES.indexOf(s.feature);
        expect(Math.abs(p.z[k] - c.z[k]) / Math.sqrt(p.variance[k])).toBeLessThanOrEqual(0.75);
        expect(Math.abs(p.z[k] - c.z[k])).toBeLessThanOrEqual(0.75);
        expect(Math.abs(p.raw[s.feature] - c.raw[k]) / Math.max(Math.abs(p.raw[s.feature]), Math.abs(c.raw[k]))).toBeLessThanOrEqual(0.15);
        expect(s.text.startsWith("Similar")).toBe(true);
      }
      for (const d of e.differences) {
        const k = GAME_FEATURES.indexOf(d.feature);
        const gap = (p.z[k] - c.z[k]) / Math.sqrt(p.variance[k]);
        const a = p.raw[d.feature], b = c.raw[k];
        const rel = Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b));
        const clearZ = Math.abs(gap) >= 1 && Math.abs(p.z[k] - c.z[k]) >= 1 && Math.sign(a - b) === Math.sign(gap);
        const plain = rel >= EXPLAIN_DIFFERENT_REL && Math.abs(a - b) >= EXPLAIN_MEANINGFUL[d.feature];
        expect(clearZ || plain).toBe(true);
        // the sentence names whoever has the higher plain value
        expect(d.text.startsWith(a > b ? "Shooter" : "Hist")).toBe(true);
      }
    }
  });
  it("a big plain gap is named as a difference even when the era scale is clipped (86% vs 61% true shooting)", async () => {
    const { explain } = await import("../lib/gameMatch/model");
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const k = GAME_FEATURES.indexOf("ts_percent");
    const c0 = matchGame(p, cands).matches[0].candidate;
    // same z (as if both were clipped to the same bound), very different plain values
    const c = { ...c0, z: c0.z.map((v, i) => (i === k ? p.z[k] : v)), raw: c0.raw.map((v, i) => (i === k ? p.raw.ts_percent * 0.7 : v)) };
    const e = explain(p, c, { game: "Shooter", season: "Hist" });
    expect(e.similarities.some((s) => s.feature === "ts_percent")).toBe(false);
    expect(e.differences.some((d) => d.feature === "ts_percent" && d.text.startsWith("Shooter shot more efficiently"))).toBe(true);
  });
  it("names a difference against a clearly different season (a rebounding big vs this shooting game)", async () => {
    const { explain } = await import("../lib/gameMatch/model");
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const k3 = GAME_FEATURES.indexOf("percent_fga_from_x3p_range");
    const big = cands.find((c) => c.z[k3] < -1.5)!;
    const e = explain(p, big, { game: "Shooter", season: "Big" });
    expect(e.differences.some((d) => d.text === "Shooter took more of his shots from three in this game than Big did that season")).toBe(true);
  });
});

describe("card highlights", () => {
  it("the two similarities shown first are different aspects of the game when possible", async () => {
    const { explain } = await import("../lib/gameMatch/model");
    const aspect: Record<string, string> = { pts_per_100_poss: "scoring", ts_percent: "scoring", usg_percent: "role", f_tr: "shot diet", percent_fga_from_x3p_range: "shot diet", ast_percent: "playmaking", tov_percent: "ball security", trb_percent: "rebounding", stl_percent: "defense", blk_percent: "defense" };
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    for (const m of matchGame(p, cands).matches) {
      const s = explain(p, m.candidate, { game: "A", season: "B" }).similarities;
      const aspects = new Set(s.map((x) => aspect[x.feature]));
      if (s.length >= 2 && aspects.size >= 2) expect(aspect[s[0].feature]).not.toBe(aspect[s[1].feature]);
    }
  });
});

describe("discovery alternatives (gsr-7)", () => {
  it("shows the next two distinct players by the same distance, never the primary again, ranks in order", async () => {
    const { MAX_DISTANCE: MD } = await import("../lib/gameMatch/model");
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const r = matchGame(p, cands, { alternatives: "discovery" });
    const ranked = matchGame(p, cands);
    expect(r.matches[0].candidate).toBe(ranked.matches[0].candidate); // same primary
    expect(r.matches.length).toBe(Math.min(3, new Set(cands.map((c) => c.playerId)).size));
    expect(new Set(r.matches.map((m) => m.candidate.playerId)).size).toBe(r.matches.length);
    for (let i = 1; i < r.matches.length; i++) expect(r.matches[i].distance).toBeGreaterThanOrEqual(r.matches[i - 1].distance);
    expect(r.matches[0].distance).toBeLessThanOrEqual(MD); // the primary still has to pass the quality bound
    // every distinct player closer than #3 is shown: nothing skipped, nothing promoted
    const byPlayer = new Map<string, number>();
    for (const c of cands) byPlayer.set(c.playerId, Math.min(byPlayer.get(c.playerId) ?? Infinity, distance(p, c)));
    const best3 = [...byPlayer.values()].sort((a, b) => a - b).slice(0, 3);
    expect(r.matches.map((m) => m.distance)).toEqual(best3);
  });
  it("still shows nothing when even the closest season fails the quality bound", () => {
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    const far = cands.map((c) => ({ ...c, z: c.z.map((v) => v + 50) }));
    expect(matchGame(p, far, { alternatives: "discovery" }).matches).toEqual([]);
  });
  it("strength labels follow the percentile bands and nearest areas appear only when nothing is similar", async () => {
    const { matchStrength } = await import("../lib/gameMatch/strength");
    expect([99, 95, 90, 85, 82, 77, 60, 52, 51].map(matchStrength)).toEqual(["very-close", "very-close", "close", "close", "fair", "fair", "loosely", "loosely", "loose"]);
    const { explain, EXPLAIN_CLOSEST_REL } = await import("../lib/gameMatch/model");
    const p = gameProfile({ player: shooter, team, opp }, pool);
    if (!p.eligible) throw new Error();
    for (const m of matchGame(p, cands, { alternatives: "discovery" }).matches) {
      const e = explain(p, m.candidate, { game: "A", season: "B" });
      if (e.similarities.length) expect(e.closest).toEqual([]);
      for (const c of e.closest) {
        const k = GAME_FEATURES.indexOf(c.feature);
        const a = p.raw[c.feature], b = m.candidate.raw[k];
        expect(Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b))).toBeLessThanOrEqual(EXPLAIN_CLOSEST_REL);
        expect(e.differences.some((d) => d.feature === c.feature)).toBe(false);
      }
    }
  });
});
