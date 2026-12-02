import { describe, expect, it } from "vitest";
import { playerTrend, productionScore, statChange, statMoves, teamTrendsBefore, trendSummary, PREGAME_SCORE_MIN } from "../lib/live/pregameTrends";
import type { LiveSeason, PlayerGameLine } from "../lib/live/types";

const day = (i: number) => new Date(Date.UTC(2026, 9, 20 + i)).toISOString().slice(0, 10);
function lines(pid: string, team: string, n: number, f: (i: number) => { pts: number; reb: number; ast: number; min?: number }): PlayerGameLine[] {
  return Array.from({ length: n }, (_, i) => {
    const v = f(i);
    return { gameId: `G${i}`, playerId: pid, teamId: team, oppTeamId: "X", date: day(i), home: true, win: true, type: "regular_season", min: v.min ?? 30, pts: v.pts, reb: v.reb, ast: v.ast, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, oreb: 0, dreb: v.reb, tov: 0, stl: 0, blk: 0, pf: 0, plusMinus: 0 } as unknown as PlayerGameLine;
  });
}
const season = (all: PlayerGameLine[]) => ({ playerLines: all, teamLines: [], games: [] }) as unknown as LiveSeason;

describe("pregame player trends", () => {
  it("percentage change from the two averages; no percentage on a tiny earlier average; missing stays missing", () => {
    expect(statChange(24, 20, "pts").pct).toBeCloseTo(20, 9);
    expect(statChange(2, 0.6, "ast").pct).toBeNull(); // under the 1-assist floor: averages only
    expect(statChange(null, 5, "reb")).toEqual({ recent: null, earlier: 5, pct: null });
    expect(productionScore({ pts: statChange(null, 5, "pts"), reb: statChange(1, 1, "reb"), ast: statChange(1, 1, "ast") })).toBeNull();
  });
  it("a jump on a tiny base doesn't outrank a big scoring jump (sqrt scaling)", () => {
    const small = productionScore({ pts: statChange(10, 10, "pts"), reb: statChange(4, 4, "reb"), ast: statChange(1.5, 0.5, "ast") })!;
    const big = productionScore({ pts: statChange(18, 12, "pts"), reb: statChange(4, 4, "reb"), ast: statChange(2, 2, "ast") })!;
    expect(big).toBeGreaterThan(small);
  });
  it("uses only games before the date, last 5 vs the earlier ones, and needs 15 games at 15+ minutes", () => {
    const l = lines("P", "T", 20, (i) => ({ pts: i < 15 ? 10 : 20, reb: 5, ast: 3 }));
    const t = playerTrend(l, day(20))!;
    expect(t.recentGames).toBe(5);
    expect(t.earlierGames).toBe(15);
    expect(t.stats.pts.recent).toBe(20);
    expect(t.stats.pts.pct).toBeCloseTo(100, 9);
    // the game on the previewed date (and after) never counts
    const later = playerTrend([...l, ...lines("P", "T", 1, () => ({ pts: 99, reb: 0, ast: 0 })).map((x) => ({ ...x, date: day(20) }))], day(20))!;
    expect(later.stats.pts.recent).toBe(20);
    expect(playerTrend(l.slice(0, 14), day(20))).toBeNull();
    expect(playerTrend(lines("Q", "T", 20, () => ({ pts: 5, reb: 1, ast: 1, min: 12 })), day(20))).toBeNull();
    // inactive for more than 7 days: not listed
    expect(playerTrend(l, day(40))).toBeNull();
  });
  it("two each way per team, a clear combined change required, nobody on both lists, other teams ignored", () => {
    const all = [
      ...lines("UP1", "T", 20, (i) => ({ pts: i < 15 ? 10 : 22, reb: 5, ast: 3 })),
      ...lines("UP2", "T", 20, (i) => ({ pts: 12, reb: i < 15 ? 4 : 9, ast: 3 })),
      ...lines("UP3", "T", 20, (i) => ({ pts: 12, reb: 4, ast: i < 15 ? 3 : 4 })),
      ...lines("DN1", "T", 20, (i) => ({ pts: i < 15 ? 20 : 9, reb: 5, ast: 3 })),
      ...lines("FLAT", "T", 20, () => ({ pts: 12, reb: 4, ast: 3 })),
      ...lines("OTHER", "U", 20, (i) => ({ pts: i < 15 ? 5 : 30, reb: 5, ast: 3 })),
    ];
    const s = season(all);
    const t = teamTrendsBefore(s, "T", day(20));
    expect(t.up.map((x) => x.playerId)).toEqual(["UP1", "UP2"]);
    expect(t.down.map((x) => x.playerId)).toEqual(["DN1"]); // only one clears the bar: shown alone, never padded
    for (const x of [...t.up, ...t.down]) expect(Math.abs(x.score)).toBeGreaterThanOrEqual(PREGAME_SCORE_MIN);
    expect([...t.up, ...t.down].some((x) => x.playerId === "OTHER" || x.playerId === "FLAT")).toBe(false);
  });
});

describe("trend summaries", () => {
  const mk = (p: [number, number], r: [number, number], a: [number, number]) => {
    const stats = { pts: statChange(p[0], p[1], "pts"), reb: statChange(r[0], r[1], "reb"), ast: statChange(a[0], a[1], "ast") };
    return { stats, score: productionScore(stats)! };
  };
  it("mixed moves are named both ways, led by the listed direction (the Nesmith case)", () => {
    const t = mk([7.6, 12.3], [5.0, 2.8], [3.2, 1.8]);
    expect(t.score).toBeGreaterThan(PREGAME_SCORE_MIN);
    const s = trendSummary(t);
    expect(s.text).toBe("Rebounding and assists are up, but scoring is down.");
    expect(s.mixed).toBe(true);
    expect(s.driver).toBe("reb");
  });
  it("one-way moves, steady stats left out, and words agree with the numbers", () => {
    const t = mk([26.8, 16.4], [4.6, 4.6], [6.8, 6.1]);
    const s = trendSummary(t);
    expect(s.text).toBe("Scoring is up over his last five games.");
    expect(statMoves(t).reb.move).toBe("steady");
    const d = mk([5.8, 9.9], [1.4, 3.5], [1.4, 2.8]);
    expect(trendSummary(d).text).toBe("Rebounding, scoring and assists are down over his last five games.");
    for (const x of [t, d]) {
      const mv = statMoves(x);
      for (const k of ["pts", "reb", "ast"] as const) {
        const diff = x.stats[k].recent! - x.stats[k].earlier!;
        if (mv[k].move === "up") expect(diff).toBeGreaterThan(0);
        if (mv[k].move === "down") expect(diff).toBeLessThan(0);
      }
    }
  });
  it("a missing stat is unknown, never steady or zero", () => {
    expect(statMoves({ stats: { pts: statChange(null, 10, "pts"), reb: statChange(4, 4, "reb"), ast: statChange(2, 2, "ast") } }).pts.move).toBe("unknown");
  });
});
