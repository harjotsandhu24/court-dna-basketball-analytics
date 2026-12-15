/**
 * Raw rows (column name -> value, as a parquet reader returns them) to the normalized shapes in types.ts.
 * Pure functions: no network, no clock. Each table has a list of REQUIRED columns; a missing one is a
 * schema change at the source and stops the refresh (the last good data stays published) instead of
 * silently producing blanks.
 */
import { LiveDataError, type BoxCounts, type GameStatus, type GameType, type LiveGame, type LivePlayer, type LiveShot, type LiveTeam, type PlayerGameLine, type TeamGameLine } from "./types";
import { leagueDateOf } from "./dates";

export type Row = Record<string, unknown>;

export const REQUIRED = {
  schedule: ["season", "game_id", "game_date", "start_time", "game_type", "home_team_id", "away_team_id", "neutral_site", "status", "status_text"],
  games: ["season", "game_id", "game_date", "game_type"],
  team_seasons: ["season", "team_id", "nba_abbrev", "full_name", "is_nba"],
  player_seasons: ["season", "player_id", "name"],
  team_game_logs: ["game_id", "team_id", "opp_team_id", "game_date", "home", "win", "min", "pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "reb", "ast", "tov"],
  player_game_logs: ["game_id", "player_id", "team_id", "opp_team_id", "game_date", "home", "win", "min", "pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "reb", "ast", "tov"],
  game_events: ["game_id", "period", "person_id", "is_field_goal", "shot_result", "shot_value", "x", "y", "home_score", "away_score", "home_team_id", "away_team_id"],
} as const;

export type TableName = keyof typeof REQUIRED;

/** Throws a schema_changed error naming the missing columns. An empty table has nothing to check. */
export function checkColumns(table: TableName, rows: readonly Row[], available?: readonly string[]): void {
  const cols = available ?? (rows.length ? Object.keys(rows[0]) : null);
  if (!cols) return;
  const missing = REQUIRED[table].filter((c) => !cols.includes(c));
  if (missing.length) throw new LiveDataError("schema_changed", `${table} is missing columns: ${missing.join(", ")}`);
}

export function str(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === "string") {
    const t = v.trim(); // the source pads some status text ("Halftime            ")
    return t.length ? t : null;
  }
  if (typeof v === "bigint" || typeof v === "number") return String(v);
  return null;
}

export function num(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

export function bool(v: unknown): boolean | null {
  if (typeof v === "boolean") return v;
  return null;
}

/** A DATE column: a Date (parquet DATE is days since epoch, decoded at UTC midnight) or "YYYY-MM-DD". */
export function dateStr(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return null;
}

/** A TIMESTAMPTZ column to an ISO UTC string. bigint values are microseconds (DuckDB's unit) or milliseconds. */
export function instantStr(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString();
  if (typeof v === "bigint") {
    const n = Number(v);
    const ms = n > 1e14 ? n / 1000 : n;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof v === "string") {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

const GAME_TYPES: Record<string, GameType> = {
  preseason: "preseason",
  regular_season: "regular_season",
  cup_final: "cup_final",
  play_in: "play_in",
  playoffs: "playoffs",
  all_star: "all_star",
};

export function gameType(v: unknown): GameType {
  const s = str(v);
  return (s && GAME_TYPES[s]) || "unknown";
}

function typeOrFromId(v: unknown, id: string): GameType {
  const t = gameType(v);
  return t === "unknown" ? gameTypeFromId(id) : t;
}

/** Overtime periods from the final status text: "Final" 0, "Final/OT" 1, "Final/OT2" 2. Null if not final text. */
export function overtimesFromText(statusText: unknown): number | null {
  const t = str(statusText);
  if (!t || !/^final/i.test(t)) return null;
  const m = /\/OT(\d*)/i.exec(t);
  if (!m) return 0;
  return m[1] ? Number(m[1]) : 1;
}

/** The game id's type prefix (00X…) as a fallback when no type column exists. */
export function gameTypeFromId(id: string): GameType {
  const p = id.slice(0, 3);
  return p === "001" ? "preseason" : p === "002" ? "regular_season" : p === "003" ? "all_star" : p === "004" ? "playoffs" : p === "005" ? "play_in" : p === "006" ? "cup_final" : "unknown";
}

/**
 * Status from the schedule. The source's status column has scheduled / in_progress / final; postponed and
 * cancelled games keep "scheduled" there and say so only in the status text, so the text is checked first.
 */
export function gameStatus(status: unknown, statusText: unknown): GameStatus {
  const text = (str(statusText) ?? "").toLowerCase();
  if (/\bppd\b|postpon/.test(text)) return "postponed";
  if (/cancel/.test(text)) return "cancelled";
  const s = str(status);
  if (s === "scheduled" || s === "in_progress" || s === "final") return s;
  return "unknown";
}

function counts(r: Row): BoxCounts {
  return {
    min: num(r.min),
    pts: num(r.pts),
    fgm: num(r.fgm),
    fga: num(r.fga),
    fg3m: num(r.fg3m),
    fg3a: num(r.fg3a),
    ftm: num(r.ftm),
    fta: num(r.fta),
    oreb: num(r.oreb),
    dreb: num(r.dreb),
    reb: num(r.reb),
    ast: num(r.ast),
    tov: num(r.tov),
    stl: num(r.stl),
    blk: num(r.blk),
    pf: num(r.pf),
    plusMinus: num(r.plus_minus),
  };
}

export function normalizeTeams(rows: readonly Row[]): Map<string, LiveTeam> {
  checkColumns("team_seasons", rows);
  const out = new Map<string, LiveTeam>();
  for (const r of rows) {
    const id = str(r.team_id);
    if (!id) continue;
    out.set(id, {
      id,
      abbrev: str(r.nba_abbrev) ?? id,
      name: str(r.full_name) ?? str(r.nba_abbrev) ?? id,
      isNba: bool(r.is_nba) ?? false,
      conference: str(r.conference),
      division: str(r.division),
    });
  }
  return out;
}

export function normalizePlayers(rows: readonly Row[]): Map<string, LivePlayer> {
  checkColumns("player_seasons", rows);
  const out = new Map<string, LivePlayer>();
  for (const r of rows) {
    const id = str(r.player_id);
    const name = str(r.name);
    if (id && name) out.set(id, { id, name });
  }
  return out;
}

export function normalizeTeamLines(rows: readonly Row[]): TeamGameLine[] {
  checkColumns("team_game_logs", rows);
  const out: TeamGameLine[] = [];
  for (const r of rows) {
    const gameId = str(r.game_id);
    const teamId = str(r.team_id);
    const date = dateStr(r.game_date);
    if (!gameId || !teamId || !date) continue;
    out.push({ gameId, teamId, oppTeamId: str(r.opp_team_id), date, home: bool(r.home), win: bool(r.win), poss: num(r.poss), ...counts(r) });
  }
  return out;
}

export function normalizePlayerLines(rows: readonly Row[], typeOfGame: (gameId: string) => GameType): PlayerGameLine[] {
  checkColumns("player_game_logs", rows);
  const out: PlayerGameLine[] = [];
  for (const r of rows) {
    const gameId = str(r.game_id);
    const playerId = str(r.player_id);
    const teamId = str(r.team_id);
    const date = dateStr(r.game_date);
    if (!gameId || !playerId || !teamId || !date) continue;
    out.push({ gameId, playerId, teamId, oppTeamId: str(r.opp_team_id), date, home: bool(r.home), win: bool(r.win), type: typeOfGame(gameId), ...counts(r) });
  }
  return out;
}

/**
 * Games: every scheduled game, with scores attached only from the verified team box score. A game that
 * the schedule calls final but has no box score yet keeps a null score ("Final, box score pending").
 */
export function normalizeGames(scheduleRows: readonly Row[], gameRows: readonly Row[], teamLines: readonly TeamGameLine[]): LiveGame[] {
  checkColumns("schedule", scheduleRows);
  checkColumns("games", gameRows);
  const typeById = new Map<string, GameType>();
  const dateById = new Map<string, string>();
  for (const g of gameRows) {
    const id = str(g.game_id);
    if (!id) continue;
    typeById.set(id, gameType(g.game_type));
    const d = dateStr(g.game_date);
    if (d) dateById.set(id, d);
  }
  const pts = new Map<string, number | null>();
  const hasBox = new Set<string>();
  for (const l of teamLines) {
    pts.set(`${l.gameId}|${l.teamId}`, l.pts);
    hasBox.add(l.gameId);
  }

  const out: LiveGame[] = [];
  const seen = new Set<string>();
  for (const r of scheduleRows) {
    const id = str(r.game_id);
    if (!id || seen.has(id)) continue; // a repeated schedule row (duplicate page) is kept once
    seen.add(id);
    const start = instantStr(r.start_time);
    const date = dateById.get(id) ?? dateStr(r.game_date) ?? (start ? leagueDateOf(new Date(start)) : null);
    if (!date) continue;
    const home = str(r.home_team_id);
    const away = str(r.away_team_id);
    let status = gameStatus(r.status, r.status_text);
    // A box score means the game was played to completion, whatever the schedule still says.
    if (hasBox.has(id) && status !== "final") status = "final";
    const boxed = hasBox.has(id);
    out.push({
      id,
      season: num(r.season) ?? 0,
      date,
      startTime: start,
      type: typeById.get(id) ?? typeOrFromId(r.game_type, id),
      homeTeamId: home,
      awayTeamId: away,
      neutralSite: bool(r.neutral_site) ?? false,
      status,
      statusText: str(r.status_text),
      label: str(r.label),
      subLabel: str(r.sub_label),
      arena: [str(r.arena_name), str(r.arena_city)].filter(Boolean).join(", ") || null,
      homeScore: boxed && home ? pts.get(`${id}|${home}`) ?? null : null,
      awayScore: boxed && away ? pts.get(`${id}|${away}`) ?? null : null,
      overtimes: status === "final" ? overtimesFromText(r.status_text) : null,
    });
  }
  // Played games the schedule doesn't list (rare exhibitions) still appear, from the game table.
  for (const g of gameRows) {
    const id = str(g.game_id);
    if (!id || seen.has(id) || !hasBox.has(id)) continue;
    const lines = teamLines.filter((l) => l.gameId === id);
    const home = lines.find((l) => l.home === true)?.teamId ?? str(g.home_team_id);
    const away = lines.find((l) => l.home === false)?.teamId ?? str(g.away_team_id);
    out.push({
      id, season: num(g.season) ?? 0, date: dateById.get(id) ?? lines[0]?.date ?? "", startTime: null, type: typeById.get(id) ?? gameTypeFromId(id),
      homeTeamId: home, awayTeamId: away, neutralSite: bool(g.neutral_site) ?? false, status: "final", statusText: null, label: null, subLabel: null, arena: null,
      homeScore: home ? pts.get(`${id}|${home}`) ?? null : null, awayScore: away ? pts.get(`${id}|${away}`) ?? null : null, overtimes: null,
    });
  }
  out.sort((a, b) => (a.date === b.date ? (a.startTime ?? "~").localeCompare(b.startTime ?? "~") || a.id.localeCompare(b.id) : a.date.localeCompare(b.date)));
  return out;
}

/** Shots from the field from play-by-play rows. Rows without a location are counted by the caller as unplotted. */
export function normalizeShots(rows: readonly Row[]): { shots: LiveShot[]; unlocated: Map<string, number> } {
  const shots: LiveShot[] = [];
  const unlocated = new Map<string, number>();
  for (const r of rows) {
    if (bool(r.is_field_goal) !== true) continue;
    const gameId = str(r.game_id);
    const playerId = str(r.person_id);
    const result = str(r.shot_result);
    if (!gameId || !playerId || (result !== "Made" && result !== "Missed")) continue;
    const x = num(r.x);
    const y = num(r.y);
    const value = num(r.shot_value);
    if (x == null || y == null || (value !== 2 && value !== 3)) {
      const k = `${gameId}|${playerId}`;
      unlocated.set(k, (unlocated.get(k) ?? 0) + 1);
      continue;
    }
    shots.push({ gameId, playerId, x, y, made: result === "Made", three: value === 3, distanceFt: num(r.shot_distance) });
  }
  return { shots, unlocated };
}
