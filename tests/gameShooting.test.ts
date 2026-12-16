import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { MIN_GAME_SHOTS, seedOf, testGame, verdictFor, zoneLines, zoneOf } from "@/lib/gameShooting";

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/gameShootingCases.json"), "utf8")) as { cases: [number[], number[]][] };

describe("Game Shooting DNA: tonight against his own season", () => {
  it("uses the site's zones (corner three at most 9.2 ft above the hoop, deep three at 30+ ft)", () => {
    expect(zoneOf(0, 20, false)).toBe(0);
    expect(zoneOf(0, 99, false)).toBe(1);
    expect(zoneOf(220, 50, true)).toBe(4);
    expect(zoneOf(0, 250, true)).toBe(5);
    expect(zoneOf(0, 300, true)).toBe(6);
  });
  it("is deterministic for a game and player", () => {
    const g = [3, 2, 1, 1, 2, 6, 0], b = [60, 40, 20, 10, 25, 70, 2];
    expect(testGame(g, b, seedOf("0022600100|1628369")).p).toBe(testGame(g, b, seedOf("0022600100|1628369")).p);
  });
  it("flags about 5% of real nights on held-out players, small and large games alike (pre-game baselines)", () => {
    const rows = fixture.cases.map(([g, b], i) => ({ n: g.reduce((x, y) => x + y, 0), nb: b.reduce((x, y) => x + y, 0), u: testGame(g, b, seedOf(`case${i}`), 600).unusual }));
    const rate = (f: (r: (typeof rows)[number]) => boolean) => { const s = rows.filter(f); return s.filter((r) => r.u).length / s.length; };
    expect(rows.length).toBeGreaterThan(1000);
    expect(rate(() => true)).toBeGreaterThan(0.035);
    expect(rate(() => true)).toBeLessThan(0.07);
    expect(rate((r) => r.n < 12)).toBeLessThan(0.08); // small games are not unusual by default
    expect(rate((r) => r.n >= 12)).toBeLessThan(0.08);
    expect(rate((r) => r.nb < 150)).toBeLessThan(0.08);
  }, 60000);
  it("a clear change is flagged, and the same shares on fewer shots are not", () => {
    const base = [120, 60, 30, 20, 40, 120, 4]; // a rim-and-threes player
    const big = testGame([1, 2, 6, 8, 0, 3, 0], base, 1); // 20 shots, mostly mid-range
    const small = testGame([1, 1, 2, 2, 0, 2, 0], base, 1); // 8 shots, a milder tilt the same way
    expect(big.unusual).toBe(true);
    expect(small.p).toBeGreaterThan(big.p);
    expect(verdictFor(6, 400, 10, null)).toBe("few_shots");
    expect(verdictFor(MIN_GAME_SHOTS, 40, 2, null)).toBe("few_games");
  });
  it("names zones only when the gap is real in shots and in share", () => {
    const usual = [0.3, 0.15, 0.1, 0.05, 0.1, 0.28, 0.02];
    const z = zoneLines([2, 2, 1, 6, 1, 3, 0], usual);
    expect(z.more[0].zone).toBe("long2");
    expect(z.fewer.map((l) => l.zone)).toContain("rim");
  });
});
