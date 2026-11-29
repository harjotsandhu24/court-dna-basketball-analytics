/**
 * Converts llimllib/nba_data parquet rows (player_game_logs, team_game_logs, game_events) into the
 * source-agnostic rows lib/style/features.ts uses. Pure, so the server adapter and the browser validation
 * harness share it.
 *
 * Season type: regular-season games only (NBA game id prefix "002"). Preseason (001), All-Star (003),
 * playoffs (004), play-in (005) and the NBA Cup final (006, which the NBA doesn't count in regular-season
 * statistics) are excluded, as they are from Basketball-Reference's season tables.
 */
import type { BoxLine, PlayerGameRow, ShotGameRow, TeamGameRow } from "./features";

type Row = Record<string, unknown>;

export const PLAYER_GAME_COLUMNS = ["game_id", "player_id", "team_id", "game_date", "min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"];
export const TEAM_GAME_COLUMNS = ["game_id", "team_id", "opp_team_id", "game_date", "min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"];
export const SHOT_EVENT_COLUMNS = ["game_id", "person_id", "is_field_goal", "shot_value", "x", "y"];

export const isRegularSeasonGame = (gameId: unknown): boolean => String(gameId).startsWith("002");

function day(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

/** A counting stat; a missing value makes the whole line unusable rather than silently zero. */
function box(r: Row): BoxLine | null {
  const out = {} as BoxLine;
  for (const k of ["min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"] as const) {
    const v = r[k];
    if (v == null) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    out[k] = n;
  }
  return out;
}

export interface Converted<T> {
  rows: T[];
  /** Regular-season lines dropped because a counting stat was missing. */
  incomplete: number;
}

export function playerGames(rows: readonly Row[]): Converted<PlayerGameRow> {
  const out: PlayerGameRow[] = [];
  let incomplete = 0;
  for (const r of rows) {
    if (!isRegularSeasonGame(r.game_id) || r.player_id == null || r.team_id == null) continue;
    const b = box(r);
    if (!b) {
      incomplete++;
      continue;
    }
    out.push({ ...b, playerId: String(r.player_id), teamId: String(r.team_id), gameId: String(r.game_id), date: day(r.game_date) });
  }
  return { rows: out, incomplete };
}

export function teamGames(rows: readonly Row[]): Converted<TeamGameRow> {
  const out: TeamGameRow[] = [];
  let incomplete = 0;
  for (const r of rows) {
    if (!isRegularSeasonGame(r.game_id) || r.team_id == null || r.opp_team_id == null) continue;
    const b = box(r);
    if (!b) {
      incomplete++;
      continue;
    }
    // The NBA's team game log records game minutes (48, or 53 with one overtime). Basketball-Reference's
    // "Tm MP" is player-minutes, five times that; the player logs sum to exactly 5x in every game checked.
    b.min *= 5;
    out.push({ ...b, teamId: String(r.team_id), oppTeamId: String(r.opp_team_id), gameId: String(r.game_id), date: day(r.game_date) });
  }
  return { rows: out, incomplete };
}

/**
 * Per player-game field-goal attempts from the play-by-play. Team shots (end-of-period heaves the NBA credits
 * to no player) have no person and are skipped, as they are absent from player box scores.
 */
export function shotGames(rows: readonly Row[]): ShotGameRow[] {
  const acc = new Map<string, ShotGameRow>();
  for (const r of rows) {
    if (r.is_field_goal !== true || r.person_id == null || !isRegularSeasonGame(r.game_id)) continue;
    const playerId = String(r.person_id);
    const gameId = String(r.game_id);
    const k = `${gameId}|${playerId}`;
    let a = acc.get(k);
    if (!a) acc.set(k, (a = { playerId, gameId, attempts: 0, located: 0, distanceSum: 0, rim: 0, threes: 0 }));
    a.attempts++;
    if (Number(r.shot_value) === 3) a.threes++;
    // Distance from the basket from the shot's location (NBA xLegacy/yLegacy, tenths of a foot, basket at the
    // origin). The NBA's own integer shot_distance column is NOT used: it disagrees with Basketball-Reference's
    // distances by a median 1.6 ft for 2025-26 qualified players, while the coordinate distance matches within
    // display rounding (docs/style-match-current.md).
    const x = r.x;
    const y = r.y;
    if (x != null && y != null && Number.isFinite(Number(x)) && Number.isFinite(Number(y))) {
      const feet = Math.hypot(Number(x), Number(y)) / 10;
      a.located++;
      a.distanceSum += feet;
      if (feet < 3) a.rim++;
    }
  }
  return [...acc.values()];
}
