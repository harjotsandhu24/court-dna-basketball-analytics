/**
 * The current season's shooting context, built from every located regular-season shot of the season so far (pure; the
 * server reads the rows in lib/live/seasonProfile.ts). Two products, both with the same definitions as the completed
 * seasons, so the court and Shooting DNA V1 treat 2026-27 exactly like 2025-26:
 *
 * - the Shooting DNA benchmark (scripts/build_shooting_dna_benchmarks.py, mirrored here: players with 300+ located
 *   attempts; corner share only for players with 50+ threes; shares rounded to 4 decimals and sorted), and
 * - the league's located-shot zone rates (the "season average" the court's tooltip shows; shot_baselines.json "shots").
 *
 * Regular-season games only (NBA game id prefix 002), as everywhere else on COURT DNA. Nothing is estimated.
 */
import { shotZone } from "../shotLocations";
import type { ShotBaseline } from "../shotLocations";
import { CORNER_Y_MAX, MIN_COMPARE_FGA, MIN_THREES, type SeasonBenchmark } from "../shootingDna";
import type { ShotZoneKey } from "../shotZones";
import type { SeasonBaseline } from "../shotZones";

type Row = Record<string, unknown>;

export const SEASON_SHOT_COLUMNS = ["game_id", "person_id", "is_field_goal", "shot_result", "shot_value", "x", "y"];
const ZONES: ShotZoneKey[] = ["x0_3", "x3_10", "x10_16", "x16_3p", "x3p", "x3d"];

export interface PlayerShotCounts {
  n: number;
  close: number;
  mid: number;
  three: number;
  corner: number;
}

export interface SeasonShotAccumulator {
  players: Map<string, PlayerShotCounts>;
  zones: Record<ShotZoneKey, [number, number]>;
  attempts: number;
  makes: number;
  /** Field-goal rows without a usable location (never estimated or placed). */
  unlocated: number;
}

export function newAccumulator(): SeasonShotAccumulator {
  return { players: new Map(), zones: Object.fromEntries(ZONES.map((z) => [z, [0, 0]])) as Record<ShotZoneKey, [number, number]>, attempts: 0, makes: 0, unlocated: 0 };
}

const num = (v: unknown): number | null => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

/** Adds one batch of play-by-play rows (any order; each row read once). */
export function accumulateShots(rows: readonly Row[], acc: SeasonShotAccumulator): SeasonShotAccumulator {
  for (const r of rows) {
    if (!(r.is_field_goal === true || r.is_field_goal === 1 || r.is_field_goal === "true")) continue;
    if (!String(r.game_id).startsWith("002")) continue;
    const result = String(r.shot_result ?? "");
    if (result !== "Made" && result !== "Missed") continue;
    const x = num(r.x), y = num(r.y), value = num(r.shot_value), pid = r.person_id == null ? "" : String(r.person_id);
    if (x == null || y == null || (value !== 2 && value !== 3) || !pid) {
      acc.unlocated += 1;
      continue;
    }
    const three = value === 3;
    const made = result === "Made";
    const z = shotZone(x, y, three);
    acc.zones[z][0] += 1;
    if (made) acc.zones[z][1] += 1;
    acc.attempts += 1;
    if (made) acc.makes += 1;
    const p = acc.players.get(pid) ?? { n: 0, close: 0, mid: 0, three: 0, corner: 0 };
    p.n += 1;
    if (three) {
      p.three += 1;
      if (y <= CORNER_Y_MAX) p.corner += 1;
    } else if (x * x + y * y < 10000) p.close += 1;
    else p.mid += 1;
    acc.players.set(pid, p);
  }
  return acc;
}

/** Python's round(v, 4): the exact binary value rounded to 4 decimals, exact ties to even (e.g. 0.28125 -> 0.2812). */
const r4 = (v: number) => {
  const s = v * 10000, f = Math.floor(s);
  if (s - f === 0.5) return (f % 2 === 0 ? f : f + 1) / 10000;
  return Number(v.toFixed(4));
};

/** The Shooting DNA benchmark, exactly as the Python script builds it for completed seasons. */
export function benchmarkFrom(acc: SeasonShotAccumulator, season: number): SeasonBenchmark {
  const cols = { close: [] as number[], mid: [] as number[], three: [] as number[], corner: [] as number[] };
  for (const p of acc.players.values()) {
    if (p.n < MIN_COMPARE_FGA) continue;
    cols.close.push(r4(p.close / p.n));
    cols.mid.push(r4(p.mid / p.n));
    cols.three.push(r4(p.three / p.n));
    if (p.three >= MIN_THREES) cols.corner.push(r4(p.corner / p.three));
  }
  for (const k of Object.keys(cols) as (keyof typeof cols)[]) cols[k].sort((a, b) => a - b);
  return { v: 1, season, min_fga: MIN_COMPARE_FGA, min_threes: MIN_THREES, corner_y_max: CORNER_Y_MAX, players: cols.close.length, corner_players: cols.corner.length, ...cols };
}

/** League zone rates from every located shot (the court's "season average"), with coverage against box-score attempts. */
export function leagueShotBaseline(acc: SeasonShotAccumulator, leagueBoxFga: number | null): ShotBaseline {
  const zones = {} as ShotBaseline["zones"];
  for (const z of ZONES) {
    const [att, made] = acc.zones[z];
    zones[z] = { attempts: att, makes: made, share: acc.attempts ? r4(att / acc.attempts) : 0, fg_pct: att ? r4(made / att) : null };
  }
  return {
    season_type: "regular",
    exact_counts: true,
    attempts: acc.attempts,
    makes: acc.makes,
    trusted_league_fga: leagueBoxFga ?? undefined,
    coverage: leagueBoxFga ? r4(acc.attempts / leagueBoxFga) : null,
    players: acc.players.size,
    population: "every located regular-season shot of the season so far (all players)",
    zones,
  };
}

/**
 * The court's band baseline for the season so far, from the same located shots (the completed seasons' band shares come
 * from Basketball-Reference; for the season in progress the located shots are the only source, and the court only
 * pairs the located-shot rates with located shots anyway). Three-pointers combine the under-30 and 30+ ft zones, as the
 * band rows do.
 */
export function seasonBaselineFrom(league: ShotBaseline): SeasonBaseline & { shots: ShotBaseline } {
  const z = league.zones;
  const band = (att: number, made: number) => ({ share: league.attempts ? r4(att / league.attempts) : 0, fg_pct: att ? r4(made / att) : null });
  return {
    players: league.players,
    league_player_seasons: league.players,
    excluded_missing: 0,
    excluded_incomplete: 0,
    excluded_overallocated: 0,
    fga_covered: league.attempts,
    league_fga: league.trusted_league_fga ?? league.attempts,
    fga_coverage: league.coverage,
    bands: {
      x0_3: band(z.x0_3.attempts, z.x0_3.makes),
      x3_10: band(z.x3_10.attempts, z.x3_10.makes),
      x10_16: band(z.x10_16.attempts, z.x10_16.makes),
      x16_3p: band(z.x16_3p.attempts, z.x16_3p.makes),
      x3p: band(z.x3p.attempts + z.x3d.attempts, z.x3p.makes + z.x3d.makes),
    },
    shots: league,
  } as SeasonBaseline & { shots: ShotBaseline };
}
