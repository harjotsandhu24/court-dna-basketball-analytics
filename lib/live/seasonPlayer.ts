/**
 * One player's season in progress, in the shapes the historical tools already read (pure; the server assembles it in
 * lib/live/seasonProfile.ts). Career Explorer gets a per-game season row and Shot Profiles a PlayerSeasonRecord-like
 * record plus the packed shot file, so the existing court, zones, deep-three line, tooltips and Shooting DNA V1 run
 * unchanged on 2026-27.
 *
 * Owner, Dec 15, 2026 (Phase A): ordinary statistics and descriptive shot charts are shown for the season in progress;
 * the 265-player gate still applies to Style Match, archetypes and the Player Map, which this module never computes.
 * Per-game values only: partial-season totals are never compared with completed seasons.
 */
import { seasonLabel } from "../config";
import { shotZone, type LocationsSummary, type ShotBaseline, type ShotFile } from "../shotLocations";
import type { SeasonBenchmark } from "../shootingDna";
import type { SeasonBaseline } from "../shotZones";
import type { BasicSeason } from "../types";
import type { LiveShot, PlayerGameLine } from "./types";

export const LIVE_SEASON_VERSION = 1;

export interface LiveSeasonPayload {
  v: number;
  season: number;
  season_label: string;
  courtDnaId: string;
  nbaId: string;
  name: string;
  /** Team of his latest game (NBA abbreviation; TeamLogo maps it). */
  team: string;
  teams: string[];
  /** Per-game season row (box score only), the shape of Career Explorer's basic seasons. */
  basic: BasicSeason;
  /** True shooting, from points, field-goal and free-throw attempts. */
  ts: number | null;
  /** Null when any game's minutes are missing (never counted as zero). */
  minutes: number | null;
  /** Latest date with one of his final games, and the source's own freshness. */
  dataThrough: string | null;
  leagueThrough: string | null;
  checkedAt: string;
  stale: boolean;
  /** Players who have reached 500 minutes and 20 games, and the Style Match gate (265; unchanged). */
  qualified: number;
  gate: number;
  /** His located shots and their coverage against his box-score attempts. */
  locations: LocationsSummary;
  file: ShotFile;
  /** League context for the same season so far (null when the season-wide read failed; comparisons are then withheld). */
  bench: SeasonBenchmark | null;
  baseline: (SeasonBaseline & { shots: ShotBaseline }) | null;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const sum = (lines: readonly PlayerGameLine[], k: keyof PlayerGameLine) => lines.reduce((a, l) => a + (typeof l[k] === "number" ? (l[k] as number) : 0), 0);
/**
 * A season total only when every game has the stat (Dec 30 audit: a missing count must never become zero). Null
 * otherwise, so percentages built from it are withheld instead of understated.
 */
export const completeSum = (lines: readonly PlayerGameLine[], k: keyof PlayerGameLine): number | null =>
  lines.every((l) => typeof l[k] === "number" && Number.isFinite(l[k] as number)) ? sum(lines, k) : null;
/** A per-game average only when every game has the stat (a missing count is never treated as zero). */
const avg = (lines: readonly PlayerGameLine[], k: keyof PlayerGameLine) => (lines.length && lines.every((l) => typeof l[k] === "number") ? r1(sum(lines, k) / lines.length) : null);
const ratio = (num: number | null, den: number | null) => (num != null && den != null && den > 0 ? r3(num / den) : null);

/** His season so far as a Career Explorer basic season (per game; COURT DNA's rounding: 1 decimal, percentages 3). */
export function basicFromLines(lines: readonly PlayerGameLine[], season: number, teams: string[]): BasicSeason {
  return {
    season,
    season_label: seasonLabel(season),
    team: teams[teams.length - 1] ?? "",
    teams,
    g: lines.length,
    mpg: avg(lines, "min"),
    basic: {
      pts: avg(lines, "pts"),
      trb: avg(lines, "reb"),
      ast: avg(lines, "ast"),
      stl: avg(lines, "stl"),
      blk: avg(lines, "blk"),
      fg_percent: ratio(completeSum(lines, "fgm"), completeSum(lines, "fga")),
      x3p_percent: ratio(completeSum(lines, "fg3m"), completeSum(lines, "fg3a")),
      ft_percent: ratio(completeSum(lines, "ftm"), completeSum(lines, "fta")),
    },
    coverage: "basic",
  };
}

export function trueShooting(lines: readonly PlayerGameLine[]): number | null {
  const fga = completeSum(lines, "fga"), fta = completeSum(lines, "fta"), pts = completeSum(lines, "pts");
  if (fga == null || fta == null || pts == null) return null;
  const den = 2 * (fga + 0.44 * fta);
  return den > 0 ? r3(pts / den) : null;
}

/**
 * Located shots against the box score, as the historical files label them: exact when attempts and makes both match,
 * partial when fewer attempts are recorded, differs otherwise (e.g. one more recorded attempt than the box score).
 */
export function locationsFrom(shots: readonly LiveShot[], box: { fga: number; fgm: number }): LocationsSummary {
  const zones: LocationsSummary["zones"] = { x0_3: [0, 0], x3_10: [0, 0], x10_16: [0, 0], x16_3p: [0, 0], x3p: [0, 0], x3d: [0, 0] };
  let makes = 0, undrawn = 0, hoop = 0;
  for (const s of shots) {
    const z = shotZone(s.x, s.y, s.three);
    zones[z][0] += 1;
    if (s.made) { zones[z][1] += 1; makes += 1; }
    if (Math.abs(s.x) > 250 || s.y < -52 || s.y > 347) undrawn += 1;
    if (s.x === 0 && s.y === 0) hoop += 1;
  }
  const attempts = shots.length;
  const status = attempts === box.fga && makes === box.fgm ? "exact" : attempts < box.fga ? "partial" : "differs";
  return { status, attempts, makes, trusted_fga: box.fga, trusted_fgm: box.fgm, coverage: box.fga > 0 ? Math.round((attempts / box.fga) * 10000) / 10000 : null, undrawn, at_hoop_centre: hoop, zones };
}

/** The record Shot Profiles' player card and court read (the fields they use; everything else stays absent). */
export function shotDnaFromLocations(loc: LocationsSummary) {
  const z = loc.zones;
  const n = loc.attempts;
  const share = (a: number) => (n ? r3(a / n) : null);
  const fg = ([a, m]: [number, number]) => (a ? r3(m / a) : null);
  const threes: [number, number] = [z.x3p[0] + z.x3d[0], z.x3p[1] + z.x3d[1]];
  return {
    locations: loc,
    percent_fga_from_x0_3_range: share(z.x0_3[0]),
    percent_fga_from_x3_10_range: share(z.x3_10[0]),
    percent_fga_from_x10_16_range: share(z.x10_16[0]),
    percent_fga_from_x16_3p_range: share(z.x16_3p[0]),
    percent_fga_from_x3p_range: share(threes[0]),
    fga: loc.trusted_fga,
    fg: loc.trusted_fgm,
    shares_total: n ? 1 : null,
    distribution_status: "ok" as const,
    fg_percent_from_x0_3_range: fg(z.x0_3),
    fg_percent_from_x3_10_range: fg(z.x3_10),
    fg_percent_from_x10_16_range: fg(z.x10_16),
    fg_percent_from_x16_3p_range: fg(z.x16_3p),
    fg_percent_from_x3p_range: fg(threes),
    avg_dist_fga: null,
    percent_assisted_x2p_fg: null,
    percent_assisted_x3p_fg: null,
    percent_dunks_of_fga: null,
    percent_corner_3s_of_3pa: null,
    corner_3_point_percent: null,
  };
}

/**
 * Players at 500+ minutes and 20+ games (Style Match's qualification rule). A game with missing minutes adds no
 * minutes; such a player counts only if his known minutes already reach 500 (never assumed from a missing value).
 */
export function qualifiedCount(lines: readonly PlayerGameLine[]): number {
  const by = new Map<string, { g: number; min: number }>();
  for (const l of lines) {
    const p = by.get(l.playerId) ?? { g: 0, min: 0 };
    p.g += 1;
    if (typeof l.min === "number" && Number.isFinite(l.min)) p.min += l.min;
    by.set(l.playerId, p);
  }
  let n = 0;
  for (const p of by.values()) if (p.g >= 20 && p.min >= 500) n += 1;
  return n;
}
