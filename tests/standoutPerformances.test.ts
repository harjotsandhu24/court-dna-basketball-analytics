import { describe, expect, it } from "vitest";
import { slateProgress, standoutPerformancesOn, standoutReason, standoutsOn } from "@/lib/live/derive";
import { buildSeason, series, T, type FixtureGame, type FixtureLine } from "./helpers/liveFixture";

/**
 * Standout performances (Phase 3, Task 1). Synthetic seasons only: no real player is named or hard-coded. The
 * "big night" slate reproduces the shape of the Dec 10 2026 problem: a 26-point / 13-assist game and a 21/10/11
 * triple-double were left out by the old points-only ranking in favour of 31- to 34-point games with ordinary
 * rebounds and assists.
 */

// A pool of ordinary earlier games: everyone scores 12-30, rebounds 2-9, assists 1-8; two 34+ point games, a few
// 13+ assist games, no triple-doubles.
const history = series(40, "2026-10-21");
const historyLines: FixtureLine[] = history.flatMap((g, i) =>
  Array.from({ length: 10 }, (_, k) => ({
    game: g.id,
    player: `H${k}`,
    team: k < 5 ? g.home : g.away,
    pts: 12 + ((i * 7 + k * 5) % 19) + (i === 3 && k === 0 ? 22 : 0) + (i === 9 && k === 2 ? 20 : 0),
    reb: 2 + ((i + k * 3) % 8),
    ast: 1 + ((i * 3 + k) % 8) + (k === 4 && i % 10 === 0 ? 6 : 0),
  })),
);

const night = "2026-12-10";
const nightGames: FixtureGame[] = [
  { id: "0022609001", date: night, home: T.LAL, away: T.GSW, score: [119, 120] },
  { id: "0022609002", date: night, home: T.BOS, away: T.NYK, score: [113, 127] },
];
const nightLines: FixtureLine[] = [
  { game: "0022609001", player: "SCORER34", team: T.LAL, pts: 34, reb: 3, ast: 7, stl: 4 },
  { game: "0022609001", player: "PLAYMAKER", team: T.GSW, pts: 26, reb: 4, ast: 13, stl: 2 },
  { game: "0022609001", player: "BIG12", team: T.LAL, pts: 12, reb: 12, ast: 4 },
  { game: "0022609002", player: "TRIPLE", team: T.NYK, pts: 21, reb: 10, ast: 11 },
  { game: "0022609002", player: "SCORER33", team: T.NYK, pts: 33, reb: 3, ast: 8 },
  { game: "0022609002", player: "SCORER31", team: T.BOS, pts: 31, reb: 5, ast: 6 },
  { game: "0022609001", player: "SCORER32", team: T.GSW, pts: 32, reb: 6, ast: 4 },
  { game: "0022609002", player: "SCORER29", team: T.NYK, pts: 29, reb: 1, ast: 5 },
  { game: "0022609002", player: "GLASS", team: T.BOS, pts: 4, reb: 19, ast: 2 },
  { game: "0022609002", player: "QUIET", team: T.BOS, pts: 8, reb: 6, ast: 7 },
];
const season = buildSeason([...history, ...nightGames], [...historyLines, ...nightLines]);
const ids = (xs: { line: { playerId: string } }[]) => xs.map((x) => x.line.playerId);

describe("standout performances: selection", () => {
  const top = standoutPerformancesOn(season, night, 5);

  it("selects a triple-double and a playmaking game that the old points-only ranking left out", () => {
    expect(ids(standoutsOn(season, night, 5))).not.toContain("TRIPLE");
    expect(ids(standoutsOn(season, night, 5))).not.toContain("PLAYMAKER");
    expect(ids(top)).toContain("TRIPLE");
    expect(ids(top)).toContain("PLAYMAKER");
  });
  it("selects an exceptional rebounding game with few points", () => {
    expect(ids(top)).toContain("GLASS");
  });
  it("leaves out lines without double figures and keeps ordinary double-doubles below rare ones", () => {
    const all = standoutPerformancesOn(season, night, 50);
    expect(ids(all)).not.toContain("QUIET");
    expect(ids(all).indexOf("BIG12")).toBeGreaterThan(ids(all).indexOf("TRIPLE"));
  });
  it("counts matching games exactly: every pool game that reached all of the line's double-figure numbers", () => {
    const pool = [...historyLines, ...nightLines];
    for (const p of standoutPerformancesOn(season, night, 50)) {
      const expected = pool.filter((l) => p.reached.every((r) => ((l as unknown as Record<string, number | undefined>)[r.key] ?? (r.key === "stl" ? 1 : 0)) >= r.value)).length;
      expect(p.matching, p.line.playerId).toBe(expected);
      expect(p.pool).toBe(pool.length);
    }
  });
  it("ranks by fewest matching games, then more categories, then the larger total, then player id", () => {
    const all = standoutPerformancesOn(season, night, 50);
    for (let i = 1; i < all.length; i++) {
      const a = all[i - 1], b = all[i];
      const total = (x: typeof a) => x.reached.reduce((s, r) => s + r.value, 0);
      const ok = a.matching < b.matching || (a.matching === b.matching && (a.reached.length > b.reached.length || (a.reached.length === b.reached.length && (total(a) > total(b) || (total(a) === total(b) && a.line.playerId < b.line.playerId)))));
      expect(ok, `${a.line.playerId} before ${b.line.playerId}`).toBe(true);
    }
  });
  it("is deterministic and identical however the lines are ordered", () => {
    const shuffled = buildSeason([...nightGames, ...history].reverse(), [...nightLines, ...historyLines].reverse());
    expect(ids(standoutPerformancesOn(shuffled, night, 5))).toEqual(ids(top));
  });
  it("leaves the featured line out before ranking, so five rows still show", () => {
    const ex = top[0];
    const without = standoutPerformancesOn(season, night, 5, { gameId: ex.line.gameId, playerId: ex.line.playerId });
    expect(ids(without)).not.toContain(ex.line.playerId);
    expect(without).toHaveLength(5);
  });
  it("does not let later games change an earlier edition", () => {
    const later = buildSeason([...history, ...nightGames, { id: "0022609100", date: "2026-12-12", home: T.BOS, away: T.NYK, score: [100, 99] }], [...historyLines, ...nightLines, { game: "0022609100", player: "LATER", team: T.BOS, pts: 22, reb: 11, ast: 12 }]);
    expect(standoutPerformancesOn(later, night, 50)).toEqual(standoutPerformancesOn(season, night, 50));
  });
});

describe("standout performances: reasons", () => {
  const all = standoutPerformancesOn(season, night, 50);
  const by = (id: string) => all.find((p) => p.line.playerId === id)!;

  it("names a triple-double with its numbers and the exact count", () => {
    const p = by("TRIPLE");
    expect(standoutReason(p)).toBe(`Triple-double: 21 points, 10 rebounds and 11 assists. ${p.matching} of ${p.pool.toLocaleString("en-US")} player games this season reached all three.`);
  });
  it("describes two-category and one-category lines from their own box score", () => {
    const p = by("PLAYMAKER");
    expect(standoutReason(p)).toBe(`Double-double: 26 points and 13 assists. ${p.matching} of ${p.pool.toLocaleString("en-US")} player games this season reached both.`);
    const g = by("GLASS");
    expect(standoutReason(g)).toBe(`19 rebounds. ${g.matching} of ${g.pool.toLocaleString("en-US")} player games this season reached that many.`);
  });
  it("never claims anything the box score doesn't contain", () => {
    for (const p of all) {
      const r = standoutReason(p);
      expect(r).not.toMatch(/game-winn|record|career|historic|best|elite/i);
      for (const c of p.reached) expect(r).toContain(String(p.line[c.key]));
    }
  });
});

describe("standout performances: partial nights and limited data", () => {
  it("ranks only finished games while others are in progress, and reports the progress", () => {
    const partial = buildSeason(
      [...history, nightGames[0], { id: "0022609002", date: night, home: T.BOS, away: T.NYK, status: "in_progress", statusText: "Q3" }, { id: "0022609003", date: night, home: T.GSW, away: T.LAL, status: "scheduled" }],
      [...historyLines, ...nightLines.filter((l) => l.game === "0022609001")],
    );
    expect(slateProgress(partial, night)).toEqual({ final: 1, total: 3 });
    expect(standoutPerformancesOn(partial, night, 5).every((p) => p.line.gameId === "0022609001")).toBe(true);
    expect(slateProgress(season, night)).toEqual({ final: 2, total: 2 });
  });
  it("doesn't count postponed games as unfinished", () => {
    const ppd = buildSeason([...nightGames, { id: "0022609004", date: night, home: T.GSW, away: T.NYK, status: "scheduled", statusText: "PPD" }], nightLines);
    expect(slateProgress(ppd, night)).toEqual({ final: 2, total: 2 });
  });
  it("works on opening night, comparing only with that night's games", () => {
    const opening = buildSeason(nightGames, nightLines);
    const top = standoutPerformancesOn(opening, night, 5);
    expect(top[0].pool).toBe(nightLines.length);
    expect(top.length).toBeGreaterThan(0);
    expect(top.every((p) => p.matching >= 1)).toBe(true);
  });
  it("returns nothing when no line reached double figures, and ignores players who didn't play", () => {
    const quiet = buildSeason([nightGames[0]], [{ game: "0022609001", player: "A", team: T.LAL, pts: 9, reb: 9, ast: 9 }, { game: "0022609001", player: "DNP", team: T.GSW, pts: 0, min: 0 }]);
    expect(standoutPerformancesOn(quiet, night, 5)).toEqual([]);
  });
});
