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
