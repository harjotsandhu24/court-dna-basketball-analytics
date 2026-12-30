import { describe, expect, it } from "vitest";
import { computeMatchView, gameInputFor, liveGameMatch } from "../lib/gameMatch/live";
import type { AssembledSeason } from "../lib/live/assemble";
import type { PlayerGameLine, TeamGameLine } from "../lib/live/types";

const counts = (o: Record<string, number>) => ({ min: 0, pts: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, reb: 0, ast: 0, tov: 0, stl: 0, blk: 0, pf: 0, plusMinus: 0, ...o });
const team = (teamId: string, o: Record<string, number>) => ({ gameId: "G1", teamId, ...counts({ min: 48, ...o }) }) as unknown as TeamGameLine;
const home = team("T1", { pts: 114, fgm: 42, fga: 88, fg3m: 13, fg3a: 36, ftm: 17, fta: 22, oreb: 10, dreb: 34, reb: 44, ast: 26, tov: 13, stl: 8, blk: 5 });
const away = team("T2", { pts: 108, fgm: 40, fga: 89, fg3m: 12, fg3a: 35, ftm: 16, fta: 21, oreb: 11, dreb: 33, reb: 44, ast: 24, tov: 14, stl: 7, blk: 4 });
const line = { gameId: "G1", teamId: "T1", playerId: "1630000", ...counts({ min: 35, pts: 34, fgm: 11, fga: 22, fg3m: 8, fg3a: 15, ftm: 4, fta: 4, dreb: 4, reb: 4, ast: 5, tov: 2, stl: 1 }) } as unknown as PlayerGameLine;
const season = (lines: TeamGameLine[], incomplete: string[] = []) => ({ teamLines: lines, incompleteGames: new Set(incomplete) }) as unknown as AssembledSeason;

describe("Daily DNA Match on live data", () => {
  it("uses team player-minutes (game minutes x 5) and refuses incomplete or unreconciled box scores", () => {
    const got = gameInputFor(season([home, away]), line);
    expect("input" in got && got.input.team.min).toBe(240);
    expect(gameInputFor(season([home, away], ["G1"]), line)).toEqual({ reason: "box score does not reconcile yet" });
    expect(gameInputFor(season([home]), line)).toEqual({ reason: "team box score missing" });
    const missing = { ...line, ast: null } as unknown as PlayerGameLine;
    expect(gameInputFor(season([home, away]), missing)).toEqual({ reason: "box score incomplete" });
  });

  it("keys a result to the game, the player and the exact numbers: a corrected box score is a new revision", async () => {
    const s = season([home, away]);
    const a = await liveGameMatch(s, line);
    const b = await liveGameMatch(s, line);
    const fixed = await liveGameMatch(s, { ...line, ast: 7 } as PlayerGameLine);
    expect(a.status).toBe("ok");
    if (a.status !== "ok" || b.status !== "ok" || fixed.status !== "ok") throw new Error();
    expect(b).toEqual(a); // deterministic for the same data
    expect(fixed.revision).not.toBe(a.revision);
    expect(a.gameId).toBe("G1");
    expect(a.playerId).toBe("1630000");
  });

  it("returns no match (never a forced one) for a small sample", () => {
    const got = gameInputFor(season([home, away]), { ...line, min: 12, fga: 4, fgm: 2, pts: 6 } as PlayerGameLine);
    if (!("input" in got)) throw new Error();
    const v = computeMatchView(got.input, "G1", "1630000", null);
    expect(v.status).toBe("ineligible");
  });

  it("shows 1 to 3 matches, each with a real pool season, labels and 1-2 reasons", () => {
    const got = gameInputFor(season([home, away]), line);
    if (!("input" in got)) throw new Error();
    const v = computeMatchView(got.input, "G1", "1630000", null);
    if (v.status !== "ok") throw new Error(v.status);
    expect(v.matches.length).toBeGreaterThanOrEqual(1);
    expect(v.matches.length).toBeLessThanOrEqual(3);
    for (const m of v.matches) {
      expect(m.season).toBeGreaterThanOrEqual(1997);
      expect(m.season).toBeLessThanOrEqual(2026);
      expect(m.seasonLabel).toBe(`${m.season - 1}-${String(m.season).slice(-2)}`);
      expect(m.reasons.length).toBeGreaterThanOrEqual(1);
      expect(m.reasons.length).toBeLessThanOrEqual(2);
      expect(m.rows.length).toBe(10);
    }
    expect(new Set(v.matches.map((m) => m.id)).size).toBe(v.matches.length);
  });

  it("excludes the featured player's own historical seasons", () => {
    const got = gameInputFor(season([home, away]), line);
    if (!("input" in got)) throw new Error();
    const first = computeMatchView(got.input, "G1", "1630000", null);
    if (first.status !== "ok") throw new Error();
    const again = computeMatchView(got.input, "G1", "1630000", first.matches[0].id);
    if (again.status === "ok") expect(again.matches.every((m) => m.id !== first.matches[0].id)).toBe(true);
  });
});

describe("Standout performances: why there is no Played-like match (display only)", () => {
  it("says 'too small a sample' only when the game was too small to match", async () => {
    const { playedLikeUnavailable } = await import("../lib/gameMatch/strength");
    const got = gameInputFor(season([home, away]), { ...line, min: 12, fga: 4, fgm: 2, pts: 6 } as PlayerGameLine);
    if (!("input" in got)) throw new Error();
    expect(playedLikeUnavailable(computeMatchView(got.input, "G1", "1630000", null))).toBe("Too small a sample (needs 20 min, 8 shots)");
  });
  it("shows the true nearest season, marked not close, when an eligible game has no convincing match", async () => {
    const { MAX_DISTANCE, matchGame, gameProfile, candidatesFrom } = await import("../lib/gameMatch/model");
    const poolJson = (await import("../lib/gameMatch/pool.json")).default;
    // An eligible but extreme line no qualified season resembles: 8 shots, all threes made, 30 free throws, 25 rebounds, 20 assists.
    const odd = { ...line, min: 40, fga: 8, fgm: 8, fg3a: 8, fg3m: 8, fta: 30, ftm: 30, pts: 54, oreb: 10, dreb: 15, reb: 25, ast: 20, tov: 0 } as unknown as PlayerGameLine;
    const got = gameInputFor(season([home, away]), odd);
    if (!("input" in got)) throw new Error();
    const v = computeMatchView(got.input, "G1", "1630000", null);
    expect(v.status).toBe("nearest");
    if (v.status !== "nearest") throw new Error();
    expect(v.matches).toHaveLength(1);
    const card = v.matches[0];
    expect(card.distance).toBeGreaterThan(MAX_DISTANCE);
    expect(card.rank).toBe(1);
    expect(card.resemblance!).toBeLessThan(77);
    // It is exactly the model's own rank-1 season: the same ordering the qualifying matches use.
    const prof = gameProfile(got.input, poolJson as never);
    if (!prof.eligible) throw new Error();
    const res = matchGame(prof, candidatesFrom(poolJson as never), { alternatives: "discovery" });
    expect(res.matches).toEqual([]);
    expect(res.nearest!.candidate.playerId).toBe(card.id);
    expect(res.nearest!.candidate.season).toBe(card.season);
    expect(Math.round(res.nearest!.distance * 1000) / 1000).toBe(card.distance);
  });
  it("still says 'no past season close enough' if the model had no candidate at all", async () => {
    const { playedLikeUnavailable, NO_CONVINCING_MATCH } = await import("../lib/gameMatch/strength");
    expect(playedLikeUnavailable({ status: "ineligible", version: "x", gameId: "G1", playerId: "1", reason: NO_CONVINCING_MATCH })).toBe("No past season close enough");
  });
  it("leaves qualifying matches exactly as before (status ok, up to three, all inside the bound)", async () => {
    const { MAX_DISTANCE } = await import("../lib/gameMatch/model");
    const got = gameInputFor(season([home, away]), line);
    if (!("input" in got)) throw new Error();
    const v = computeMatchView(got.input, "G1", "1630000", null);
    expect(v.status).toBe("ok");
    if (v.status !== "ok") throw new Error();
    expect(v.matches[0].distance).toBeLessThanOrEqual(MAX_DISTANCE);
    expect(v.matches[0].rank).toBe(1);
  });
  it("says 'not available yet' when the box score isn't ready or the match failed", async () => {
    const { playedLikeUnavailable } = await import("../lib/gameMatch/strength");
    const v = await liveGameMatch(season([home, away], ["G1"]), line);
    expect(v.status).toBe("unavailable");
    expect(playedLikeUnavailable(v)).toBe("Not available yet");
    expect(playedLikeUnavailable(null)).toBe("Not available yet");
    // An older, settled night names the source gap instead of promising it later (owner, Dec 29).
    expect(playedLikeUnavailable(v, true)).toBe("Box score incomplete in the source data");
    expect(playedLikeUnavailable(null, true)).toBe("Not available yet");
  });
});
