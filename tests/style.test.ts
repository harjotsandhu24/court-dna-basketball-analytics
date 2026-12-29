/**
 * Current-season Style Match: formulas, conventions, normalization parity with the Python pipeline,
 * snapshot rules and matching. Real-data fixtures come from the browser validation run
 * (docs/qa/court-dna-2/style-match/); the step3 fixture was produced by running analysis/step3 itself.
 */
import { describe, expect, it } from "vitest";
import parity from "./fixtures/style_parity_2026.json";
import step3 from "./fixtures/style_step3_synthetic.json";
import { buildSeason, publish, publishedMinutes, type BoxLine, type Feature, type PlayerGameRow, type ShotGameRow, type TeamGameRow } from "@/lib/style/features";
import { isQualified, quantileLinear, standardize } from "@/lib/style/cohort";
import { computeStyleSeason, playerStyleState, StyleDataError, STYLE_MIN_COHORT, type ScheduledGame } from "@/lib/style/season";
import { playerGames, shotGames, teamGames } from "@/lib/style/llimllibRows";
import { currentMatches, historyWindowBounds, profileShifts } from "@/lib/style/matching";
import { FEATURE_WEIGHTS, SIMILARITY_FEATURES, WINSOR_LOWER_PCTILE, WINSOR_UPPER_PCTILE } from "@/lib/config";
import { findClosestMatches, similarityIndex, type SimilarityPoolEntry } from "@/lib/similarity";

const F = SIMILARITY_FEATURES as readonly Feature[];
type Fix = typeof parity;
const KEYS = parity.boxKeys as (keyof BoxLine)[];
const toBox = (arr: number[]): BoxLine => Object.fromEntries(KEYS.map((k, i) => [k, arr[i]])) as unknown as BoxLine;

/** Season totals from the fixture as one synthetic game per stint (formulas only use totals). */
function rowsFor(p: Fix["players"][number]) {
  const pg: PlayerGameRow[] = [];
  const tg: TeamGameRow[] = [];
  for (const s of p.stints) {
    const t = (parity.teams as Record<string, { team: number[]; opp: number[] }>)[s.team];
    const gid = `002X${s.team}`;
    pg.push({ ...toBox(s.box), playerId: p.nba, teamId: s.team, gameId: gid, date: "2026-01-01" });
    tg.push({ ...toBox(t.team), teamId: s.team, oppTeamId: `opp${s.team}`, gameId: gid, date: "2026-01-01" });
    tg.push({ ...toBox(t.opp), teamId: `opp${s.team}`, oppTeamId: s.team, gameId: gid, date: "2026-01-01" });
  }
  const sh: ShotGameRow[] = [{ playerId: p.nba, gameId: pg[0].gameId, ...p.shots }];
  return buildSeason({ playerGames: pg, teamGames: tg, shotGames: sh }).players.get(p.nba)!;
}

// Documented tolerances (docs/style-match-current.md): half of Basketball-Reference's display precision for
// player-only rates; a little more for team-relative rates of traded players and for play-by-play distance
// features, where individual shots near the 3 ft line can be located differently.
const MAX_DEV: Record<Feature, number> = {
  pts_per_100_poss: 0.15, usg_percent: 0.1, ts_percent: 0.0007, f_tr: 0.0007, avg_dist_fga: 0.25, percent_fga_from_x0_3_range: 0.016,
  percent_fga_from_x3p_range: 0.0006, ast_percent: 0.1, tov_percent: 0.2, trb_percent: 0.1, stl_percent: 0.06, blk_percent: 0.06,
};

describe("12 features vs Basketball-Reference (2025-26 sample)", () => {
  for (const p of parity.players) {
    it(`${p.name} (${p.bbref.team})`, () => {
      const s = rowsFor(p);
      for (const f of F) {
        const ref = (p.bbref.v as Record<string, number | null>)[f];
        if (ref == null) continue;
        // Basketball-Reference's 3-team row for Kyle Anderson averages its own team rows inconsistently
        // (its stints give 7.1 ft; its combined row says 7.7). The pooled per-shot value is the definition.
        if (p.id === "anderky01" && f === "avg_dist_fga") continue;
        expect(Math.abs((s.exact[f] as number) - ref), `${f}`).toBeLessThanOrEqual(MAX_DEV[f]);
      }
    });
  }

  it("rounds inputs to the published precision, as the historical tables were", () => {
    const s = rowsFor(parity.players[0]);
    for (const f of F) expect(s.features[f]).toBe(publish(f, s.exact[f]));
    expect(publish("ts_percent", 0.4125)).toBe(0.413);
    expect(publish("stl_percent", 2.35)).toBe(2.4);
    expect(publish("usg_percent", null)).toBeNull();
  });

  it("standardized values match the stored historical vectors", () => {
    const ref = parity.reference as Record<string, { lo: number; hi: number; mean: number; std: number }>;
    let worst = 0;
    for (const p of parity.players) {
      const s = rowsFor(p);
      for (const f of F) {
        const r = ref[f];
        const z = (Math.min(r.hi, Math.max(r.lo, s.features[f] as number)) - r.mean) / r.std;
        worst = Math.max(worst, Math.abs(z - (p.storedZ as Record<string, number>)[f]));
      }
    }
    expect(worst).toBeLessThan(0.15); // largest single gap (a rim-share classification difference); median is ~0.002
  });
});

describe("qualification", () => {
  it("uses 20 games and 500 published (whole) minutes", () => {
    expect(isQualified(20, 500)).toBe(true);
    expect(isQualified(19, 2000)).toBe(false);
    expect(isQualified(60, 499)).toBe(false);
    expect(publishedMinutes(499.908)).toBe(500); // Asa Newell 2025-26: qualified on Basketball-Reference
    expect(publishedMinutes(499.4)).toBe(499);
  });
});

describe("normalization is analysis/step3, line for line", () => {
  it("matches the Python pipeline's z-scores on a synthetic season", () => {
    const members = step3.members.map((m) => ({ id: m.player_id, games: m.g, minutes: m.mp, features: m as unknown as Record<string, number> }));
    const out = standardize(members);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect([...out.qualified].sort()).toEqual(step3.qualified);
    for (const [id, z] of Object.entries(step3.z as Record<string, Record<string, number>>)) {
      for (const f of F) expect(out.z.get(id)![f]).toBeCloseTo(z[f], 9);
    }
  });

  it("keeps the original constants", () => {
    expect(WINSOR_LOWER_PCTILE).toBe(0.01);
    expect(WINSOR_UPPER_PCTILE).toBe(0.99);
    expect(Object.values(FEATURE_WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(quantileLinear([1, 2, 3, 4], 0.5)).toBe(2.5);
  });

  it("stops instead of imputing when a qualified player has a missing input", () => {
    const members = step3.members.map((m, i) => ({ id: m.player_id, games: m.g, minutes: m.mp, features: { ...(m as unknown as Record<string, number | null>), ...(i === 0 ? { blk_percent: null } : {}) } }));
    members[0].games = 82;
    members[0].minutes = 2000;
    const out = standardize(members);
    expect(out.ok).toBe(false);
  });
});

// --- synthetic season helpers ------------------------------------------------------------------------------
const line = (o: Partial<BoxLine> = {}): BoxLine => ({ min: 30, fgm: 6, fga: 13, fg3m: 2, fg3a: 5, ftm: 3, fta: 4, oreb: 1, dreb: 4, reb: 5, ast: 4, tov: 2, stl: 1, blk: 1, pts: 17, ...o });

function synthSeason(nPlayers: number, nights: number, opts: { breakGame?: string } = {}) {
  const pg: PlayerGameRow[] = [];
  const tg: TeamGameRow[] = [];
  const sg: ShotGameRow[] = [];
  const schedule: ScheduledGame[] = [];
  const teams = Math.ceil(nPlayers / 8) * 2;
  for (let n = 0; n < nights; n++) {
    const date = `2026-${String(11 + Math.floor(n / 28)).padStart(2, "0")}-${String((n % 28) + 1).padStart(2, "0")}`.replace("2026-13", "2027-01").replace("2026-14", "2027-02").replace("2026-15", "2027-03");
    for (let t = 0; t < teams; t += 2) {
      const gameId = `0022600${String(n).padStart(3, "0")}${t}`;
      schedule.push({ gameId, date, status: "final" });
      for (const side of [t, t + 1]) {
        const team = `T${side}`;
        const opp = `T${side === t ? t + 1 : t}`;
        let pts = 0;
        let fga = 0;
        for (let k = 0; k < 8; k++) {
          const pid = `P${side}_${k}`;
          const l = line({ min: 30 + (k % 3), pts: 10 + k, fga: 8 + k, fg3a: k % 4, ast: k % 5, stl: k % 2, blk: (k + side) % 3, oreb: k % 2, reb: 3 + (k % 4) });
          pts += l.pts;
          fga += l.fga;
          pg.push({ ...l, playerId: pid, teamId: team, gameId, date });
          if (gameId !== opts.breakGame) sg.push({ playerId: pid, gameId, attempts: l.fga, located: l.fga, distanceSum: l.fga * (5 + k + side * 0.1), rim: Math.max(0, 4 - k + (side % 2)), threes: l.fg3a });
        }
        tg.push({ ...line({ min: 240, pts, fga, fgm: Math.round(fga * 0.45), fg3a: 12, oreb: 8, dreb: 30, reb: 38, tov: 13, ast: 20 }), teamId: team, oppTeamId: opp, gameId, date });
      }
    }
  }
  return { pg, tg, sg, schedule };
}

describe("dated snapshots", () => {
  it("publishes no match until the cohort reaches the threshold, then snapshots on the opening night, Mondays and the latest night", () => {
    const d = synthSeason(16, 40);
    const base = { season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: d.sg, schedule: d.schedule, today: "2027-12-31", dataVersion: "t", computedAt: "t" };
    const closed = computeStyleSeason({ ...base, minCohort: 33 }); // 32 players in the synthetic season
    expect(closed.gateOpenedOn).toBeNull();
    expect(closed.snapshots).toHaveLength(0);
    expect(playerStyleState(closed, "P0_0").kind).toBe("cohort");
    const open = computeStyleSeason({ ...base, minCohort: 32 });
    expect(open.gateOpenedOn).not.toBeNull();
    expect(open.snapshots[0].through).toBe(open.gateOpenedOn);
    expect(open.snapshots[open.snapshots.length - 1].through).toBe(open.through);
    for (const s of open.snapshots.slice(1, -1)) expect(new Date(`${s.through}T12:00:00Z`).getUTCDay()).toBe(1);
    expect(STYLE_MIN_COHORT).toBe(265);
  });

  it("is reproducible: the same games give byte-identical snapshots", () => {
    const d = synthSeason(16, 30);
    const run = () => computeStyleSeason({ season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: d.sg, schedule: d.schedule, today: "2027-12-31", dataVersion: "v", computedAt: "c", minCohort: 16 });
    expect(JSON.stringify(run())).toBe(JSON.stringify(run()));
  });

  it("ignores duplicate rows", () => {
    const d = synthSeason(16, 30);
    const once = computeStyleSeason({ season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: d.sg, schedule: d.schedule, today: "2027-12-31", dataVersion: "v", computedAt: "c", minCohort: 16 });
    const twice = computeStyleSeason({ season: 2027, playerGames: [...d.pg, ...d.pg.slice(0, 50)], teamGames: [...d.tg, ...d.tg.slice(0, 5)], shotGames: d.sg, schedule: d.schedule, today: "2027-12-31", dataVersion: "v", computedAt: "c", minCohort: 16 });
    expect(twice.snapshots).toEqual(once.snapshots);
    expect(twice.checks.duplicateRows).toBe(55);
  });

  it("stops at the night before a recent incomplete game, and leaves out an old one", () => {
    const d = synthSeason(16, 30);
    const last = d.schedule[d.schedule.length - 1];
    const recent = computeStyleSeason({ season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: d.sg.filter((s) => s.gameId !== last.gameId), schedule: d.schedule, today: last.date, dataVersion: "v", computedAt: "c", minCohort: 16 });
    expect(recent.through! < last.date).toBe(true);
    expect(recent.checks.pendingFrom).toBe(last.date);
    const old = computeStyleSeason({ season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: d.sg.filter((s) => s.gameId !== d.schedule[0].gameId), schedule: d.schedule, today: "2027-12-31", dataVersion: "v", computedAt: "c", minCohort: 16 });
    expect(old.checks.excludedGames.map((g) => g.gameId)).toContain(d.schedule[0].gameId);
    expect(old.through).toBe(last.date);
  });

  it("an earlier snapshot is rebuilt from earlier games only (never from today's totals)", () => {
    const d = synthSeason(16, 40);
    const full = computeStyleSeason({ season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: d.sg, schedule: d.schedule, today: "2027-12-31", dataVersion: "v", computedAt: "c", minCohort: 16 });
    const first = full.snapshots[0];
    const cut = computeStyleSeason({ season: 2027, playerGames: d.pg.filter((r) => r.date <= first.through), teamGames: d.tg.filter((r) => r.date <= first.through), shotGames: d.sg, schedule: d.schedule.filter((g) => g.date <= first.through), today: "2027-12-31", dataVersion: "v", computedAt: "c", minCohort: 16 });
    expect(cut.snapshots[cut.snapshots.length - 1].rows).toEqual(first.rows);
  });

  it("a qualified player with no located shots stops the snapshot (no partial profile)", () => {
    const d = synthSeason(16, 30);
    const sg = d.sg.map((s) => (s.playerId === "P0_0" ? { ...s, located: 0, distanceSum: 0, rim: 0 } : s));
    expect(() => computeStyleSeason({ season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: sg, schedule: d.schedule, today: "2027-12-31", dataVersion: "v", computedAt: "c", minCohort: 16 })).toThrow(StyleDataError);
  });
});

describe("source rows (llimllib/nba_data)", () => {
  it("keeps regular-season games only and converts team game minutes to team minutes", () => {
    const base = { player_id: 1, team_id: 2, opp_team_id: 3, game_date: "2026-11-01", min: 48, fgm: 1, fga: 2, fg3m: 0, fg3a: 1, ftm: 0, fta: 0, oreb: 0, dreb: 1, reb: 1, ast: 0, tov: 0, stl: 0, blk: 0, pts: 2 };
    const t = teamGames([{ ...base, game_id: "0022600001" }, { ...base, game_id: "0062600001" }, { ...base, game_id: "0042600101" }]);
    expect(t.rows).toHaveLength(1);
    expect(t.rows[0].min).toBe(240);
    expect(playerGames([{ ...base, game_id: "0012600001" }]).rows).toHaveLength(0);
    expect(playerGames([{ ...base, game_id: "0022600001", pts: null }]).incomplete).toBe(1);
  });

  it("measures distance from the shot coordinates, with the rim band below 3 ft", () => {
    const rows = [
      { game_id: "0022600001", person_id: 7, is_field_goal: true, shot_value: 2, x: 0, y: 29 }, // 2.9 ft
      { game_id: "0022600001", person_id: 7, is_field_goal: true, shot_value: 2, x: 30, y: 0 }, // 3.0 ft
      { game_id: "0022600001", person_id: 7, is_field_goal: true, shot_value: 3, x: 220, y: 50 },
      { game_id: "0022600001", person_id: null, is_field_goal: true, shot_value: 3, x: 0, y: 600 }, // team heave
      { game_id: "0022600001", person_id: 7, is_field_goal: false, shot_value: null, x: null, y: null },
    ];
    const [s] = shotGames(rows);
    expect(s.attempts).toBe(3);
    expect(s.rim).toBe(1);
    expect(s.threes).toBe(1);
    expect(s.distanceSum).toBeCloseTo(2.9 + 3 + Math.hypot(220, 50) / 10, 9);
  });

  it("returns null, never zero, for a zero denominator", () => {
    const b = buildSeason({
      playerGames: [{ ...line({ fga: 0, fta: 0, fg3a: 0, fgm: 0, pts: 0, tov: 0 }), playerId: "a", teamId: "T", gameId: "g", date: "2026-11-01" }],
      teamGames: [
        { ...line({ min: 240 }), teamId: "T", oppTeamId: "O", gameId: "g", date: "2026-11-01" },
        { ...line({ min: 240 }), teamId: "O", oppTeamId: "T", gameId: "g", date: "2026-11-01" },
      ],
      shotGames: [],
    });
    const p = b.players.get("a")!;
    expect(p.features.ts_percent).toBeNull();
    expect(p.features.avg_dist_fga).toBeNull();
    expect(p.missing.avg_dist_fga).toBe("no located shots");
  });
});

describe("matching against history", () => {
  const pool: SimilarityPoolEntry[] = [1997, 2001, 2016, 2021, 2022, 2026].map((season, i) => ({
    player_id: i === 5 ? "self01" : `h${i}`,
    player: `H${i}`,
    season,
    season_label: String(season),
    pos_group: "Guard",
    archetype: "x",
    vector: Object.fromEntries(F.map((f, j) => [f, (i + j) / 10])),
  }));

  it("windows are measured from the current season and end with the season before", () => {
    expect(historyWindowBounds("all", 2027, 1997)).toEqual([1997, 2026]);
    expect(historyWindowBounds("2000", 2027, 1997)).toEqual([2000, 2026]);
    expect(historyWindowBounds("10", 2027, 1997)).toEqual([2017, 2026]);
    expect(historyWindowBounds("5", 2027, 1997)).toEqual([2022, 2026]);
  });

  it("uses the original engine, excludes the player's own seasons and later seasons", () => {
    const vector = Object.fromEntries(F.map((f, j) => [f, j / 10]));
    const q = { nbaId: "1", name: "Q", season: 2027, vector, historicalId: "self01" };
    const m = currentMatches(q, pool, "all");
    expect(m.map((x) => x.player_id)).not.toContain("self01");
    expect(m[0].similarity).toBeCloseTo(similarityIndex(vector, pool[0].vector), 12);
    expect(currentMatches(q, pool, "5").map((x) => x.season)).toEqual([2022]);
    expect(currentMatches(q, pool, "all", { includeOwnSeasons: true }).map((x) => x.player_id)).toContain("self01");
    // identical to calling findClosestMatches directly with the same candidates
    const direct = findClosestMatches({ ...pool[0], player_id: "self01", season: 2027, vector }, pool, { seasonMode: "all" }, 8);
    expect(m.map((x) => x.similarity)).toEqual(direct.map((x) => x.similarity));
  });

  it("explains changes with the weighted feature shifts", () => {
    const a = Object.fromEntries(F.map((f) => [f, 0]));
    const b = { ...a, percent_fga_from_x3p_range: 1, blk_percent: 0.5 };
    expect(profileShifts(a, b)[0].feature).toBe("percent_fga_from_x3p_range");
  });
});

describe("Player Map: current points on the shared basis", () => {
  it("projects a current vector without moving any historical position", async () => {
    const { readFileSync } = await import("fs");
    const { createHash } = await import("crypto");
    const { computeSharedEmbedding, sharedBasis, projectVector } = await import("@/lib/embedding");
    const pool = JSON.parse(readFileSync("public/data/similarity_pool.json", "utf8")) as SimilarityPoolEntry[];
    const coords = computeSharedEmbedding(pool);
    const hash = createHash("sha256").update(JSON.stringify([...coords.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)))).digest("hex");
    expect(hash).toBe("49d79e5cab90b3b71380d359a1b6d74ecc717a1c415f63f700f444fb9a864892"); // recorded before the basis was exposed
    const basis = sharedBasis(pool)!;
    const e = pool[0];
    expect(projectVector(basis, e.vector)).toEqual(coords.get(`${e.player_id}_${e.season}`));
    const current = Object.fromEntries(F.map((f) => [f, 0.5]));
    expect(projectVector(basis, current)).not.toBeNull();
    expect(computeSharedEmbedding(pool).size).toBe(coords.size);
  });
});

describe("automatic opening and labels", () => {
  it("opens on the first night the pool reaches the threshold, with no other switch, and carries the update time", () => {
    const d = synthSeason(16, 40);
    const base = { season: 2027, playerGames: d.pg, teamGames: d.tg, shotGames: d.sg, schedule: d.schedule, today: "2027-12-31", dataVersion: "v", computedAt: "2026-12-01T12:00:00Z" };
    // Day by day, as nightly refreshes would see it: closed until 32 players qualify, then open.
    const dates = [...new Set(d.schedule.map((g) => g.date))].sort();
    let openedOn: string | null = null;
    for (const day of dates) {
      const s = computeStyleSeason({ ...base, today: day, playerGames: d.pg.filter((r) => r.date <= day), teamGames: d.tg.filter((r) => r.date <= day), shotGames: d.sg, schedule: d.schedule.filter((g) => g.date <= day), minCohort: 32 });
      const st = playerStyleState(s, "P0_0");
      if (st.kind === "open") {
        openedOn = day;
        expect(s.qualifiedNow).toBeGreaterThanOrEqual(32);
        expect(st.updatedAt).toBe("2026-12-01T12:00:00Z");
        expect(st.snapshots.at(-1)!.g).toBeGreaterThanOrEqual(20);
        break;
      }
      expect(st.kind).toBe("cohort");
      if (st.kind === "cohort") expect(st.qualifiedNow).toBeLessThan(32);
    }
    expect(openedOn).not.toBeNull();
  });
});
