/**
 * One season's dated Style Match snapshots, built from game-level rows. Pure: the server adapter
 * (lib/live/style.ts) does the I/O and caching; tests and the validation harness call this directly.
 *
 * What it guarantees:
 * - Only complete game nights are used. A night counts once every regular-season game on it is final with
 *   both team box scores, player points that add up to each team's points, and play-by-play shots for at
 *   least 98% of the box-score field-goal attempts. A recent night that isn't complete yet stops the data
 *   at the night before, so a snapshot never mixes a partly updated night. A game still incomplete after
 *   RECENT_DAYS is left out (and reported) rather than freezing the season.
 * - The cohort, normalization, weights and similarity are the historical model's (lib/style/cohort.ts,
 *   lib/similarity.ts). Nothing is imputed: a qualified player with a missing input stops the snapshot.
 * - Style Match opens only once the season's qualified cohort reaches minCohort players (see
 *   STYLE_MIN_COHORT). Before that, only qualification progress is published.
 * - Every snapshot is rebuilt from the games up to its date, with the cohort qualified by that date: never
 *   from present-day totals. Its id names the season, the date and the model version.
 */
import { SIMILARITY_FEATURES } from "../config";
import { buildSeason, publishedMinutes, type Feature, type PlayerGameRow, type ShotGameRow, type TeamGameRow } from "./features";
import { isQualified, standardize, type FeatureReference } from "./cohort";

export const FEATURE_ORDER = SIMILARITY_FEATURES as readonly Feature[];

/**
 * Style Match opens when at least this many players have qualified (20 games and 500 minutes). 265 is the
 * smallest qualified cohort of any historical season (1998-99, a 50-game lockout season), so no current
 * profile is ever standardized against a smaller population than a historical one was. Backtests on 2024-25
 * and 2025-26 (docs/style-match-current.md) put the cohort at that size in mid-January.
 */
export const STYLE_MIN_COHORT = 265;
/** Bump whenever the computation changes; it is part of every snapshot id and of the cache key. */
export const STYLE_MODEL_VERSION = "sm1";
export const RECENT_DAYS = 2;
const PBP_COVERAGE_MIN = 0.98;

export type GameStatusLite = "scheduled" | "in_progress" | "final" | "postponed" | "cancelled" | "unknown";

export interface ScheduledGame {
  gameId: string;
  date: string;
  status: GameStatusLite;
}

export interface StyleSnapshotRow {
  id: string;
  g: number;
  mp: number;
  /** Rounded inputs, in FEATURE_ORDER. */
  f: number[];
  /** Standardized vector, in FEATURE_ORDER, 4 decimals (the precision of the historical vectors). */
  z: number[];
}

export interface StyleSnapshot {
  id: string;
  through: string;
  qualified: number;
  reference: FeatureReference[];
  rows: StyleSnapshotRow[];
}

export interface StyleChecks {
  completeGames: number;
  excludedGames: { gameId: string; date: string; reason: string }[];
  pendingFrom: string | null;
  duplicateRows: number;
}

export interface StyleSeason {
  season: number;
  model: string;
  dataVersion: string;
  computedAt: string;
  minCohort: number;
  /** Latest league date whose games are all complete; null before the first complete night. */
  through: string | null;
  qualifiedNow: number;
  gateOpenedOn: string | null;
  /** Games and published minutes for every player through `through`: { nbaId: [g, mp] }. */
  progress: Record<string, [number, number]>;
  snapshots: StyleSnapshot[];
  checks: StyleChecks;
}

export interface StyleSeasonInput {
  season: number;
  playerGames: readonly PlayerGameRow[];
  teamGames: readonly TeamGameRow[];
  shotGames: readonly ShotGameRow[];
  schedule: readonly ScheduledGame[];
  /** Today's league date (America/New_York), YYYY-MM-DD. */
  today: string;
  dataVersion: string;
  computedAt: string;
  minCohort?: number;
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday on or after a date (league dates are calendar dates; UTC noon avoids DST edges). */
function isMonday(date: string): boolean {
  return new Date(`${date}T12:00:00Z`).getUTCDay() === 1;
}

const r4 = (x: number) => Math.round(x * 10000) / 10000;

export class StyleDataError extends Error {}

export function computeStyleSeason(input: StyleSeasonInput): StyleSeason {
  const minCohort = input.minCohort ?? STYLE_MIN_COHORT;

  // --- duplicates first, so sums below never double count ---------------------------------------------
  const dedupe = <T,>(rows: readonly T[], key: (r: T) => string) => {
    const seen = new Set<string>();
    return rows.filter((r) => (seen.has(key(r)) ? false : (seen.add(key(r)), true)));
  };
  const allPg = dedupe(input.playerGames, (r) => `${r.gameId}|${r.playerId}`);
  const allTg = dedupe(input.teamGames, (r) => `${r.gameId}|${r.teamId}`);
  const allSg = dedupe(input.shotGames, (r) => `${r.gameId}|${r.playerId}`);
  const duplicateRows = input.playerGames.length - allPg.length + (input.teamGames.length - allTg.length) + (input.shotGames.length - allSg.length);

  // --- game completeness -------------------------------------------------------------------------------
  const teamLines = new Map<string, TeamGameRow[]>();
  for (const t of allTg) teamLines.set(t.gameId, [...(teamLines.get(t.gameId) ?? []).filter((x) => x.teamId !== t.teamId), t]);
  const playerPts = new Map<string, number>(); // game|team -> summed player points
  for (const p of allPg) playerPts.set(`${p.gameId}|${p.teamId}`, (playerPts.get(`${p.gameId}|${p.teamId}`) ?? 0) + p.pts);
  const pbpAttempts = new Map<string, number>();
  for (const s of allSg) pbpAttempts.set(s.gameId, (pbpAttempts.get(s.gameId) ?? 0) + s.attempts);

  const why = (g: ScheduledGame): string | null => {
    const lines = teamLines.get(g.gameId) ?? [];
    if (lines.length !== 2) return "team box score missing";
    for (const t of lines) if (playerPts.get(`${g.gameId}|${t.teamId}`) !== t.pts) return "player points don't add up to the team score";
    const fga = lines[0].fga + lines[1].fga;
    if (fga > 0 && (pbpAttempts.get(g.gameId) ?? 0) < PBP_COVERAGE_MIN * fga) return "play-by-play shots missing";
    return null;
  };

  const byDate = new Map<string, ScheduledGame[]>();
  for (const g of input.schedule) byDate.set(g.date, [...(byDate.get(g.date) ?? []), g]);
  const dates = [...byDate.keys()].sort();
  const recentFrom = addDays(input.today, -RECENT_DAYS);
  const included = new Set<string>();
  const excluded: StyleChecks["excludedGames"] = [];
  let through: string | null = null;
  let pendingFrom: string | null = null;
  for (const d of dates) {
    if (d > input.today) break;
    const games = byDate.get(d)!;
    const recent = d >= recentFrom;
    let stop = false;
    const tonight: string[] = [];
    for (const g of games) {
      if (g.status === "postponed" || g.status === "cancelled") continue;
      if (g.status !== "final") {
        if (recent) stop = true; // still to be played or in progress
        else excluded.push({ gameId: g.gameId, date: d, reason: `status ${g.status} after ${RECENT_DAYS} days` });
        continue;
      }
      const problem = why(g);
      if (problem == null) tonight.push(g.gameId);
      else if (recent) stop = true; // likely still being processed upstream
      else excluded.push({ gameId: g.gameId, date: d, reason: problem });
    }
    if (stop) {
      pendingFrom = d;
      break;
    }
    for (const id of tonight) included.add(id);
    if (tonight.length) through = d;
  }

  const pg = allPg.filter((r) => included.has(r.gameId));
  const tg = allTg.filter((r) => included.has(r.gameId));
  const sg = allSg.filter((r) => included.has(r.gameId));

  const latest = buildSeason({ playerGames: pg, teamGames: tg, shotGames: sg, through: through ?? undefined });
  const progress: StyleSeason["progress"] = {};
  for (const p of latest.players.values()) progress[p.playerId] = [p.games, publishedMinutes(p.box.min)];

  // --- when the cohort first reached minCohort (cumulative games and minutes by date) -------------------
  const perDate = new Map<string, PlayerGameRow[]>();
  for (const r of pg) perDate.set(r.date, [...(perDate.get(r.date) ?? []), r]);
  const cum = new Map<string, { g: number; min: number }>();
  const seenGame = new Set<string>();
  let gateOpenedOn: string | null = null;
  let qualifiedCount = 0;
  for (const d of [...perDate.keys()].sort()) {
    for (const r of perDate.get(d)!) {
      const k = `${r.gameId}|${r.playerId}`;
      if (seenGame.has(k)) continue;
      seenGame.add(k);
      const c = cum.get(r.playerId) ?? { g: 0, min: 0 };
      const before = isQualified(c.g, publishedMinutes(c.min));
      c.g += 1;
      c.min += r.min;
      cum.set(r.playerId, c);
      if (!before && isQualified(c.g, publishedMinutes(c.min))) qualifiedCount++;
    }
    if (gateOpenedOn == null && qualifiedCount >= minCohort) gateOpenedOn = d;
  }

  // --- snapshots: the opening night, each Monday after it, and the latest complete night ----------------
  const snapshotDates: string[] = [];
  if (gateOpenedOn && through) {
    snapshotDates.push(gateOpenedOn);
    for (let d = addDays(gateOpenedOn, 1); d < through; d = addDays(d, 1)) if (isMonday(d)) snapshotDates.push(d);
    if (through !== gateOpenedOn) snapshotDates.push(through);
  }
  const snapshots: StyleSnapshot[] = [];
  for (const d of snapshotDates) {
    const b = d === through ? latest : buildSeason({ playerGames: pg, teamGames: tg, shotGames: sg, through: d });
    const members = [...b.players.values()].map((p) => ({ id: p.playerId, games: p.games, minutes: publishedMinutes(p.box.min), features: p.features }));
    const cohort = standardize(members);
    if (!cohort.ok) throw new StyleDataError(`Snapshot ${d}: ${cohort.reason}`);
    const rows: StyleSnapshotRow[] = [];
    for (const id of cohort.qualified) {
      const p = b.players.get(id)!;
      const z = cohort.z.get(id)!;
      rows.push({ id, g: p.games, mp: publishedMinutes(p.box.min), f: FEATURE_ORDER.map((f) => p.features[f] as number), z: FEATURE_ORDER.map((f) => r4(z[f])) });
    }
    rows.sort((a, c) => (a.id < c.id ? -1 : 1));
    snapshots.push({ id: `${input.season}-${d}-${STYLE_MODEL_VERSION}`, through: d, qualified: rows.length, reference: FEATURE_ORDER.map((f) => cohort.reference[f]), rows });
  }

  const qualifiedNow = [...latest.players.values()].filter((p) => isQualified(p.games, publishedMinutes(p.box.min))).length;
  return {
    season: input.season,
    model: STYLE_MODEL_VERSION,
    dataVersion: input.dataVersion,
    computedAt: input.computedAt,
    minCohort,
    through,
    qualifiedNow,
    gateOpenedOn,
    progress,
    snapshots,
    checks: { completeGames: included.size, excludedGames: excluded, pendingFrom, duplicateRows },
  };
}

/** A player's snapshots, oldest first, as feature-keyed vectors. */
export function playerSnapshots(season: StyleSeason, playerId: string) {
  const out: { id: string; through: string; qualified: number; g: number; mp: number; features: Record<Feature, number>; vector: Record<Feature, number> }[] = [];
  for (const s of season.snapshots) {
    const row = s.rows.find((r) => r.id === playerId);
    if (!row) continue;
    out.push({
      id: s.id,
      through: s.through,
      qualified: s.qualified,
      g: row.g,
      mp: row.mp,
      features: Object.fromEntries(FEATURE_ORDER.map((f, i) => [f, row.f[i]])) as Record<Feature, number>,
      vector: Object.fromEntries(FEATURE_ORDER.map((f, i) => [f, row.z[i]])) as Record<Feature, number>,
    });
  }
  return out;
}

export interface PlayerStyleSnapshot {
  id: string;
  through: string;
  qualified: number;
  g: number;
  mp: number;
  vector: Record<string, number>;
}

export type StyleMatchState =
  | { kind: "open"; snapshots: PlayerStyleSnapshot[]; dataVersion: string; updatedAt: string }
  | { kind: "cohort"; qualifiedNow: number; minCohort: number; through: string | null; progress: [number, number] | null; updatedAt: string }
  | { kind: "player"; qualifiedNow: number; through: string | null; progress: [number, number] | null; updatedAt: string }
  | { kind: "unavailable" };

/** What the Player Evolution page shows for one player. */
export function playerStyleState(style: StyleSeason | null, playerId: string): StyleMatchState {
  if (!style) return { kind: "unavailable" };
  const progress = style.progress[playerId] ?? null;
  if (!style.gateOpenedOn || style.snapshots.length === 0) {
    return { kind: "cohort", qualifiedNow: style.qualifiedNow, minCohort: style.minCohort, through: style.through, progress, updatedAt: style.computedAt };
  }
  const snaps = playerSnapshots(style, playerId).map(({ id, through, qualified, g, mp, vector }) => ({ id, through, qualified, g, mp, vector }));
  const latest = style.snapshots[style.snapshots.length - 1];
  // A player who dropped out of the latest snapshot can't be: qualification only grows. Require the latest.
  if (!snaps.length || snaps[snaps.length - 1].through !== latest.through) return { kind: "player", qualifiedNow: style.qualifiedNow, through: style.through, progress, updatedAt: style.computedAt };
  return { kind: "open", snapshots: snaps, dataVersion: style.dataVersion, updatedAt: style.computedAt };
}
