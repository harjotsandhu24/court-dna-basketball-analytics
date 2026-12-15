import { describe, expect, it } from "vitest";
import { classify, currentSummary, whatChanged } from "../lib/live/whatChanged";
import { zoneHighlights, ZONE_PCT_MIN_ATTEMPTS } from "../lib/live/zoneSummary";
import type { PlayerGameLine } from "../lib/live/types";
import type { ShotZoneKey } from "../lib/shotZones";

const g = (o: Partial<PlayerGameLine>): PlayerGameLine =>
  ({ gameId: "G", playerId: "P", teamId: "T", oppTeamId: "O", date: "2026-11-01", home: true, win: true, type: "regular_season", min: 30, pts: 10, reb: 5, ast: 3, fgm: 4, fga: 10, fg3m: 1, fg3a: 3, ftm: 1, fta: 2, oreb: 1, dreb: 4, tov: 2, stl: 1, blk: 0, pf: 2, plusMinus: 0, ...o }) as unknown as PlayerGameLine;
const many = (n: number, o: Partial<PlayerGameLine>) => Array.from({ length: n }, () => g(o));

describe("What changed", () => {
  it("needs both a relative and an absolute move to call it a change", () => {
    expect(classify("pts", 11.2, 10).move).toBe("steady"); // +12% but only 1.2 points
    expect(classify("pts", 12, 10).move).toBe("up");
    expect(classify("ast", 0.5, 0.3).move).toBe("steady"); // big % on a tiny base
    expect(classify("ts_pct", 0.62, 0.59).move).toBe("steady");
    expect(classify("ts_pct", 0.64, 0.59).move).toBe("up");
  });
  it("biggest moves first, the chart's own stat left out, sentences match the numbers", () => {
    const before = many(10, { pts: 10, reb: 5, ast: 3, fga: 10, fg3a: 3, min: 30 });
    const now = many(10, { pts: 16, reb: 5, ast: 1, fga: 12, fg3a: 7, min: 31 });
    const o = whatChanged(now, before, "pts");
    expect(o.map((x) => x.key)).not.toContain("pts");
    expect(o.length).toBeGreaterThanOrEqual(2);
    expect(o.length).toBeLessThanOrEqual(3);
    for (const x of o) {
      if (x.move === "up") expect(x.now).toBeGreaterThan(x.before);
      if (x.move === "down") expect(x.now).toBeLessThan(x.before);
    }
    expect(o.find((x) => x.key === "fg3a_rate")?.text).toBe("He took more of his shots from three: 58%, up from 30%.");
    expect(o.find((x) => x.key === "ast")?.text).toBe("He set up fewer baskets: 1.0 assists a game, down from 3.0.");
    const withPts = whatChanged(now, before, "reb");
    expect(withPts.find((x) => x.key === "pts")?.text).toBe("He scored more: 16.0 points a game, up from 10.0.");
  });
  it("fills with 'held steady' lines when little moved; nothing to compare gives a plain summary instead", () => {
    const same = many(10, {});
    const o = whatChanged(same, same, "pts");
    expect(o.length).toBe(2);
    expect(o.every((x) => x.move === "steady")).toBe(true);
    expect(whatChanged(same, null, "pts")).toEqual([]);
    expect(currentSummary(many(3, { pts: 12, reb: 4, ast: 2 }))[0]).toBe("Over these 3 games he averaged 12.0 points, 4.0 rebounds and 2.0 assists.");
  });
});

describe("Shot zone summary (phones)", () => {
  const z = (o: Partial<Record<ShotZoneKey, [number, number]>>) => ({ x0_3: [0, 0], x3_10: [0, 0], x10_16: [0, 0], x16_3p: [0, 0], x3p: [0, 0], x3d: [0, 0], ...o }) as Record<ShotZoneKey, [number, number]>;
  it("the zones he shot from most, court order, FG% only with enough attempts", () => {
    const h = zoneHighlights(z({ x0_3: [22, 14], x3_10: [16, 7], x10_16: [4, 1], x16_3p: [1, 0], x3p: [44, 22] }));
    expect(h.map((x) => x.zone)).toEqual(["x0_3", "x3_10", "x3p"]);
    expect(h[0].pct).toBeCloseTo(14 / 22, 9);
    expect(h.every((x) => x.att >= ZONE_PCT_MIN_ATTEMPTS)).toBe(true);
  });
  it("tiny samples get counts, never a percentage", () => {
    const h = zoneHighlights(z({ x0_3: [3, 2], x3p: [2, 0] }));
    expect(h.length).toBe(2);
    expect(h.every((x) => x.pct == null)).toBe(true);
    expect(zoneHighlights(z({}))).toEqual([]);
  });
});
