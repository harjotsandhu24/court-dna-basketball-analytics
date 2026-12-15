import { describe, expect, it, vi } from "vitest";
import { addDays, formatTipTime, leagueDateOf, parseLeagueDate, seasonForDate } from "@/lib/live/dates";
import { formatDelta, formatMetric, metricOver } from "@/lib/live/metrics";
import { checkColumns, gameStatus, instantStr, normalizeShots, overtimesFromText } from "@/lib/live/normalize";
import { isDelayed } from "@/lib/live/assemble";
import { featuredPerformances, latestCompletedDate, MIN_BASELINE_GAMES, pregameBaseline, standoutsOn, teamFormBefore, trendingAsOf, windowAt } from "@/lib/live/derive";
import { packShots, periodScores, shotProfile } from "@/lib/live/pbp";
import { decodeShots } from "@/lib/shotLocations";
import { historicalLink, normalizeName } from "@/lib/live/identity";
import { fetchWithRetry } from "@/lib/live/sources/llimllib";
import { LiveDataError, type BoxCounts, type LiveShot } from "@/lib/live/types";
import { buildSeason, series, T } from "./helpers/liveFixture";

const box = (o: Partial<BoxCounts>): BoxCounts => ({ min: null, pts: null, fgm: null, fga: null, fg3m: null, fg3a: null, ftm: null, fta: null, oreb: null, dreb: null, reb: null, ast: null, tov: null, stl: null, blk: null, pf: null, plusMinus: null, ...o });

describe("league dates and time zones", () => {
  it("groups a late Pacific tip-off under its Eastern date, not the UTC date", () => {
    // 10:00 pm ET on Nov 27 is 03:00 UTC on Nov 28: still Nov 27 in the league's zone
    expect(leagueDateOf(new Date("2026-11-28T03:00:00Z"))).toBe("2026-11-27");
    // a 10:30 pm PT tip-off (06:30 UTC) is 1:30 am ET: the NBA still lists it on Nov 27, which is why game
    // dates come from the source's game_date and the instant is only a fallback
    expect(leagueDateOf(new Date("2026-11-28T06:30:00Z"))).toBe("2026-11-28");
  });
  it("handles both daylight-saving transitions without hour arithmetic", () => {
    expect(formatTipTime("2026-11-01T23:30:00Z")).toBe("6:30 PM ET"); // after fall back (EST, UTC-5)
    expect(formatTipTime("2026-10-31T23:30:00Z")).toBe("7:30 PM ET"); // before (EDT, UTC-4)
    expect(formatTipTime("2027-03-15T23:30:00Z")).toBe("7:30 PM ET"); // after spring forward
    expect(formatTipTime("2026-11-29T00:30:00Z", "America/Los_Angeles")).toMatch(/^4:30 PM PST$/);
  });
  it("shows TBD for a missing or bad tip time", () => {
    expect(formatTipTime(null)).toBe("TBD");
    expect(formatTipTime("not a date")).toBe("TBD");
  });
  it("validates route dates strictly", () => {
    expect(parseLeagueDate("2026-11-27")).toBe("2026-11-27");
    for (const bad of ["2026-02-30", "2026-13-01", "26-11-27", "2026-11-27x", "", "2026/11/27"]) expect(parseLeagueDate(bad), bad).toBeNull();
  });
  it("maps dates to season end years and steps across month ends", () => {
    expect(seasonForDate("2026-10-20")).toBe(2027);
    expect(seasonForDate("2027-06-15")).toBe(2027);
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("metric definitions", () => {
  const g1 = box({ pts: 30, fgm: 10, fga: 20, fg3m: 4, fg3a: 8, fta: 8, min: 36 });
  const g2 = box({ pts: 10, fgm: 4, fga: 4, fg3m: 0, fg3a: 0, fta: 2, min: 20 });
  it("computes window rates from summed counts, not averaged percentages", () => {
    // summed: 14/24 = .5833; averaged per-game would be (.5 + 1.0)/2 = .75
    expect(metricOver("fg_pct", [g1, g2])).toBeCloseTo(14 / 24, 10);
    expect(metricOver("ts_pct", [g1, g2])).toBeCloseTo(40 / (2 * (24 + 0.44 * 10)), 10);
    expect(metricOver("efg_pct", [g1, g2])).toBeCloseTo((14 + 0.5 * 4) / 24, 10);
    expect(metricOver("fg3a_rate", [g1, g2])).toBeCloseTo(8 / 24, 10);
    expect(metricOver("pts", [g1, g2])).toBe(20);
  });
  it("returns null (shown as —) for a zero denominator or a missing count, and keeps a real zero", () => {
    expect(metricOver("fg_pct", [box({ fgm: 0, fga: 0 })])).toBeNull();
    expect(metricOver("pts", [g1, box({ pts: null })])).toBeNull();
    expect(metricOver("pts", [box({ pts: 0 })])).toBe(0);
    expect(metricOver("pts", [])).toBeNull();
    expect(formatMetric("ts_pct", null)).toBe("—");
    expect(formatMetric("fg_pct", 0)).toBe("0.0%");
  });
  it("formats deltas symmetrically with a true minus sign", () => {
    expect(formatDelta("pts", 3.25)).toBe("+3.3");
    expect(formatDelta("pts", -3.25)).toBe("−3.3");
    expect(formatDelta("ts_pct", -0.031)).toBe("−3.1 pts");
    expect(formatDelta("pts", 0)).toBe("±0.0");
  });
});

describe("normalization and validation", () => {
  it("reads postponed and cancelled games from the status text, and overtimes from the final text", () => {
    expect(gameStatus("scheduled", "PPD")).toBe("postponed");
    expect(gameStatus("scheduled", "Postponed")).toBe("postponed");
    expect(gameStatus("scheduled", "Cancelled")).toBe("cancelled");
    expect(gameStatus("in_progress", "Halftime")).toBe("in_progress");
    expect(gameStatus("weird", null)).toBe("unknown");
    expect(overtimesFromText("Final")).toBe(0);
    expect(overtimesFromText("Final/OT")).toBe(1);
    expect(overtimesFromText("Final/OT3")).toBe(3);
    expect(overtimesFromText("7:30 pm ET")).toBeNull();
  });
  it("decodes DuckDB microsecond timestamps and Date objects", () => {
    expect(instantStr(BigInt(Date.parse("2026-11-28T00:30:00Z")) * BigInt(1000))).toBe("2026-11-28T00:30:00.000Z");
    expect(instantStr(new Date("2026-11-28T00:30:00Z"))).toBe("2026-11-28T00:30:00.000Z");
    expect(instantStr("garbage")).toBeNull();
  });
  it("stops on a source schema change instead of producing blanks", () => {
    expect(() => checkColumns("player_game_logs", [{ game_id: "1", player_id: "2" }])).toThrowError(LiveDataError);
    try {
      checkColumns("player_game_logs", [{ game_id: "1" }]);
    } catch (e) {
      expect((e as LiveDataError).reason).toBe("schema_changed");
    }
  });
  it("attaches scores only from the box score; a final without a box score stays null; a 0 is kept", () => {
    const s = buildSeason(
      [
        { id: "0022600001", date: "2026-11-01", home: T.BOS, away: T.NYK, score: [0, 2] },
        { id: "0022600002", date: "2026-11-01", home: T.LAL, away: T.GSW, status: "final", statusText: "Final" },
        { id: "0022600003", date: "2026-11-02", home: T.LAL, away: T.GSW, start: null },
      ],
      [],
    );
    const [a, b, c] = ["0022600001", "0022600002", "0022600003"].map((id) => s.gamesById.get(id)!);
    expect(a.homeScore).toBe(0);
    expect(a.awayScore).toBe(2);
    expect(b.status).toBe("final");
    expect(b.homeScore).toBeNull();
    expect(c.startTime).toBeNull();
    expect(s.warnings.some((w) => /waiting for their box score/.test(w))).toBe(true);
  });
  it("keeps one row per game from a duplicated schedule page and one per (game, player)", () => {
    const g = { id: "0022600010", date: "2026-11-03", home: T.BOS, away: T.NYK, score: [10, 8] as [number, number] };
    const s = buildSeason([g, g], [
      { game: g.id, player: "1", team: T.BOS, pts: 10 },
      { game: g.id, player: "1", team: T.BOS, pts: 10 },
      { game: g.id, player: "2", team: T.NYK, pts: 8 },
    ]);
    expect(s.games.filter((x) => x.id === g.id)).toHaveLength(1);
    expect(s.playerLines).toHaveLength(2);
    expect(s.warnings.some((w) => /duplicate player/.test(w))).toBe(true);
    expect(s.incompleteGames.has(g.id)).toBe(false);
  });
  it("marks a game incomplete when player points don't add up to the team score, keeping the result", () => {
    const g = { id: "0022600011", date: "2026-11-03", home: T.BOS, away: T.NYK, score: [100, 90] as [number, number] };
    const s = buildSeason([g], [{ game: g.id, player: "1", team: T.BOS, pts: 60 }, { game: g.id, player: "2", team: T.NYK, pts: 90 }]);
    expect(s.incompleteGames.has(g.id)).toBe(true);
    expect(s.gamesById.get(g.id)!.homeScore).toBe(100);
  });
  it("calls data delayed only when it is old AND games were scheduled in between", () => {
    expect(isDelayed("2026-11-25T12:00:00Z", "2026-11-28T12:00:00Z", ["2026-11-26"])).toBe(true);
    expect(isDelayed("2026-11-25T12:00:00Z", "2026-11-28T12:00:00Z", ["2026-11-20"])).toBe(false); // no games since (break)
    expect(isDelayed("2026-11-28T02:00:00Z", "2026-11-28T12:00:00Z", ["2026-11-27"])).toBe(false);
    expect(isDelayed(null, "2026-11-28T12:00:00Z", [])).toBe(true);
  });
  it("counts shots without a location instead of plotting them", () => {
    const { shots, unlocated } = normalizeShots([
      { game_id: "g", person_id: "p", is_field_goal: true, shot_result: "Made", shot_value: 3, x: 10, y: 250 },
      { game_id: "g", person_id: "p", is_field_goal: true, shot_result: "Missed", shot_value: 2, x: null, y: null },
      { game_id: "g", person_id: "p", is_field_goal: false, shot_result: "Made", shot_value: 1, x: null, y: null },
    ]);
    expect(shots).toHaveLength(1);
    expect(unlocated.get("g|p")).toBe(1);
  });
});

describe("derived editions", () => {
  const games = series(20, "2026-10-25");
  const lines = games.flatMap((g, i) => [
    { game: g.id, player: "A", team: T.BOS, pts: i < 15 ? 10 : 30, ast: 3 },
    { game: g.id, player: "B", team: T.NYK, pts: 20, ast: i === 19 ? 9 : 2 },
  ]);
  const s = buildSeason(games, lines, { players: { A: "Alpha Player", B: "Beta Player" } });
  const last = games[19];

  it("team records exclude the previewed game and anything after it", () => {
    const f = teamFormBefore(s, T.BOS, last.date);
    expect(f.wins + f.losses).toBe(19);
    expect(f.last10).toHaveLength(10);
    expect(f.last10.every((g) => g.date < last.date)).toBe(true);
    expect(f.last10Margin.games).toBe(10);
  });
  it("pregame baselines use only earlier appearances of the same game type", () => {
    const b = pregameBaseline(s, "A", last.date, "regular_season", ["pts"]);
    expect(b.games).toBe(19);
    expect(b.values.pts).toBeCloseTo((15 * 10 + 4 * 30) / 19, 10);
  });
  it("standouts rank by points, then assists, then player id", () => {
    const top = standoutsOn(s, last.date, 2);
    expect(top.map((p) => p.line.playerId)).toEqual(["A", "B"]);
    const tie = buildSeason([games[0]], [{ game: games[0].id, player: "Z", team: T.BOS, pts: 20, ast: 1 }, { game: games[0].id, player: "Y", team: T.NYK, pts: 20, ast: 5 }, { game: games[0].id, player: "X", team: T.NYK, pts: 20, ast: 5 }]);
    expect(standoutsOn(tie, games[0].date).map((p) => p.line.playerId)).toEqual(["X", "Y", "Z"]);
  });
  it("features one card with the chart series and the scoring baseline as context", () => {
    const f = featuredPerformances(s, last.date);
    expect(f).toHaveLength(1); // a small season: under the early-season pool, so the single highest Game Score
    expect(f[0].kind).toBe("fallback");
    expect(f[0].performance.line.playerId).toBe("A");
    expect(f[0].baseline.games).toBeGreaterThanOrEqual(MIN_BASELINE_GAMES);
    expect(f[0].delta).not.toBeNull();
    expect(f[0].series.at(-1)!.current).toBe(true);
  });
  it("gives no points-above-average context before the player has enough earlier games", () => {
    const early = featuredPerformances(s, games[1].date)[0];
    expect(early.kind).toBe("fallback");
    expect(early.delta).toBeNull();
  });
  it("trends compare the last 5 with every earlier game (no overlap) and need 10 earlier games", () => {
    const t = trendingAsOf(s, last.date);
    expect(t.risers[0].playerId).toBe("A");
    expect(t.risers[0].recent.games).toBe(5);
    expect(t.risers[0].prior.games).toBe(15);
    expect(t.risers[0].delta).toBeCloseTo(30 - 10, 10);
    expect(t.fallers).toHaveLength(0); // B is flat
    expect(trendingAsOf(s, games[13].date).risers).toHaveLength(0); // only 14 games: not enough
  });
  it("leaves players out of trends when their last game is more than a week old", () => {
    expect(trendingAsOf(s, addDays(last.date, 8)).risers).toHaveLength(0);
  });
  it("windows end at the selected game and the previous window never overlaps", () => {
    const arr = Array.from({ length: 12 }, (_, i) => i);
    expect(windowAt(arr, 11, 5)).toEqual({ current: [7, 8, 9, 10, 11], previous: [2, 3, 4, 5, 6], complete: true });
    expect(windowAt(arr, 3, 5)).toEqual({ current: [0, 1, 2, 3], previous: null, complete: false });
    expect(windowAt(arr, 6, null).current).toHaveLength(7);
  });
  it("finds the latest completed date", () => {
    expect(latestCompletedDate(s, "2026-12-31")).toBe(last.date);
    expect(latestCompletedDate(s, "2026-10-01")).toBeNull();
  });
});

describe("play-by-play derivations", () => {
  it("returns quarter scores only when they reconcile with the final score", () => {
    const rows = [
      { period: 1, home_score: 25, away_score: 20 },
      { period: 2, home_score: 50, away_score: 48 },
      { period: 3, home_score: 75, away_score: 70 },
      { period: 4, home_score: 99, away_score: 99 },
      { period: 5, home_score: 110, away_score: 105 },
    ];
    expect(periodScores(rows, { home: 110, away: 105 })).toEqual([
      { period: 1, home: 25, away: 20 }, { period: 2, home: 25, away: 28 }, { period: 3, home: 25, away: 22 }, { period: 4, home: 24, away: 29 }, { period: 5, home: 11, away: 6 },
    ]);
    expect(periodScores(rows, { home: 111, away: 105 })).toBeNull();
    expect(periodScores(rows.slice(0, 2), { home: 50, away: 48 })).toBeNull();
  });
  it("classifies deep threes at exactly 30 ft with the historical integer rule", () => {
    const shots: LiveShot[] = [
      { gameId: "g", playerId: "p", x: 0, y: 300, made: true, three: true, distanceFt: 30 },
      { gameId: "g", playerId: "p", x: 0, y: 299, made: false, three: true, distanceFt: 29 },
      { gameId: "g", playerId: "p", x: 0, y: 5, made: true, three: false, distanceFt: 0 },
    ];
    const p = shotProfile(shots, { fga: 4, fgm: 2 }, 1);
    expect(p.zones.x3d).toEqual([1, 1]);
    expect(p.zones.x3p).toEqual([1, 0]);
    expect(p.zones.x0_3).toEqual([1, 1]);
    expect(p.coverage).toBe(0.75);
    expect(p.unlocated).toBe(1);
  });
  it("packs shots in the historical file format, round-tripping through the existing decoder", () => {
    const shots: LiveShot[] = [
      { gameId: "g", playerId: "p", x: -220, y: 20, made: true, three: true, distanceFt: 22 },
      { gameId: "g", playerId: "p", x: 15, y: -30, made: false, three: false, distanceFt: 3 },
    ];
    const s = packShots(shots);
    const decoded = decodeShots({ v: 2, player_id: "p", season: 2027, season_type: "regular", attempts: s.length / 5, makes: 1, s });
    expect(decoded.map((d) => [d.sx - 250, d.sy - 52.5, d.made, d.three])).toEqual([[-220, 20, true, true], [15, -30, false, false]]);
  });
});

describe("historical identity bridge", () => {
  it("normalizes accents, punctuation and suffixes", () => {
    expect(normalizeName("Luka Dončić")).toBe("luka doncic");
    expect(normalizeName("Jaren Jackson Jr.")).toBe("jaren jackson");
    expect(normalizeName("De'Aaron Fox")).toBe("de aaron fox");
  });
  it("links only when the id map AND the current name agree", () => {
    expect(historicalLink("2544", "LeBron James")).toEqual({ status: "linked", courtDnaId: "jamesle01", name: "LeBron James" });
    expect(historicalLink("2544", "Someone Else").status).toBe("name_mismatch");
    expect(historicalLink("2544", null).status).toBe("name_mismatch");
    expect(historicalLink("999999999", "LeBron James").status).toBe("none");
  });
});

describe("source fetching", () => {
  const ok = () => new Response("{}", { status: 200 });
  it("waits for Retry-After on 429 and then succeeds", async () => {
    const sleeps: number[] = [];
    const f = vi.fn().mockResolvedValueOnce(new Response("", { status: 429, headers: { "retry-after": "3" } })).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", f);
    await fetchWithRetry("https://x", {}, 3, async (ms) => { sleeps.push(ms); });
    expect(f).toHaveBeenCalledTimes(2);
    expect(sleeps[0]).toBe(3000);
    vi.unstubAllGlobals();
  });
  it("gives up after bounded attempts with a rate_limited reason", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
    await expect(fetchWithRetry("https://x", {}, 2, async () => {})).rejects.toMatchObject({ reason: "rate_limited" });
    vi.unstubAllGlobals();
  });
  it("does not retry an auth refusal and retries server errors", async () => {
    const f403 = vi.fn().mockResolvedValue(new Response("", { status: 403 }));
    vi.stubGlobal("fetch", f403);
    await expect(fetchWithRetry("https://x", {}, 3, async () => {})).rejects.toMatchObject({ reason: "source_unreachable" });
    expect(f403).toHaveBeenCalledTimes(1);
    const f5 = vi.fn().mockResolvedValueOnce(new Response("", { status: 502 })).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", f5);
    await fetchWithRetry("https://x", {}, 3, async () => {});
    expect(f5).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });
});
