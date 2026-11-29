/**
 * Normalized current-season data. Every page and derived statistic reads these shapes, never a provider's
 * raw columns, so a second provider only needs a new adapter (lib/live/sources/*).
 *
 * Conventions
 * - Ids are the NBA's ids as strings (player "2544", team "1610612747", game "0022600123").
 * - `season` is the season's END year, the same convention as the historical data (2027 = 2026-27).
 * - `date` is the league's game date, YYYY-MM-DD in US Eastern time, which is how games are grouped.
 * - `startTime` is an ISO-8601 UTC instant, or null when the source gives no tip-off time (shown "TBD").
 * - Missing values are null, never 0: a real zero (0 points, 0 three-point attempts) is kept as 0.
 */

export type GameType = "preseason" | "regular_season" | "cup_final" | "play_in" | "playoffs" | "all_star" | "unknown";

/** Explicit statuses. `in_progress` is only ever shown with the time it was observed; there is no live clock. */
export type GameStatus = "scheduled" | "in_progress" | "final" | "postponed" | "cancelled" | "unknown";

export interface LiveTeam {
  id: string;
  abbrev: string;
  name: string;
  isNba: boolean;
  conference: string | null;
  division: string | null;
}

export interface LiveGame {
  id: string;
  season: number;
  date: string;
  startTime: string | null;
  type: GameType;
  homeTeamId: string | null;
  awayTeamId: string | null;
  neutralSite: boolean;
  status: GameStatus;
  /** The source's own status words ("7:30 pm ET", "Final", "PPD"), shown only as supporting text. */
  statusText: string | null;
  label: string | null;
  subLabel: string | null;
  arena: string | null;
  /** Points from the verified team box score; null until the box score exists (never inferred). */
  homeScore: number | null;
  awayScore: number | null;
  /** Number of overtime periods, from the play-by-play; null when the play-by-play isn't available. */
  overtimes: number | null;
}

/** Counting stats shared by player and team lines. */
export interface BoxCounts {
  min: number | null;
  pts: number | null;
  fgm: number | null;
  fga: number | null;
  fg3m: number | null;
  fg3a: number | null;
  ftm: number | null;
  fta: number | null;
  oreb: number | null;
  dreb: number | null;
  reb: number | null;
  ast: number | null;
  tov: number | null;
  stl: number | null;
  blk: number | null;
  pf: number | null;
  plusMinus: number | null;
}

export interface TeamGameLine extends BoxCounts {
  gameId: string;
  teamId: string;
  oppTeamId: string | null;
  date: string;
  home: boolean | null;
  win: boolean | null;
  /** Possessions counted from the play-by-play by the source (not a box-score estimate); null if unavailable. */
  poss: number | null;
}

export interface PlayerGameLine extends BoxCounts {
  gameId: string;
  playerId: string;
  teamId: string;
  oppTeamId: string | null;
  date: string;
  home: boolean | null;
  win: boolean | null;
  type: GameType;
}

export interface LivePlayer {
  id: string;
  name: string;
}

/** One shot from the field from the play-by-play, in the same tenths-of-a-foot frame as the historical shot files. */
export interface LiveShot {
  gameId: string;
  playerId: string;
  x: number;
  y: number;
  made: boolean;
  three: boolean;
  distanceFt: number | null;
}

export interface PeriodScore {
  period: number;
  home: number;
  away: number;
}

export interface DatasetFreshness {
  /** When the source last published this dataset (UTC ISO), from its metadata; null if not published. */
  updated: string | null;
}

export interface Freshness {
  provider: string;
  providerLabel: string;
  /** When this server last fetched and validated the data (UTC ISO). */
  checkedAt: string;
  /** Latest league date with at least one final game in the box scores. */
  dataThrough: string | null;
  datasets: Record<string, DatasetFreshness>;
  /** True when the source hasn't published within the expected window during the season. */
  delayed: boolean;
  /** True when a refresh failed and this is the last validated data being served instead. */
  stale?: boolean;
}

export interface Capabilities {
  schedule: boolean;
  scores: boolean;
  playerStats: boolean;
  playByPlay: boolean;
  shots: boolean;
}

export interface LiveSeason {
  season: number;
  teams: Map<string, LiveTeam>;
  players: Map<string, LivePlayer>;
  games: LiveGame[];
  gamesById: Map<string, LiveGame>;
  teamLines: TeamGameLine[];
  playerLines: PlayerGameLine[];
  capabilities: Capabilities;
  freshness: Freshness;
  /** Problems found while validating; shown in the status panel, never hidden. */
  warnings: string[];
}

/** Why live data isn't shown. Each one renders its own honest message. */
export type LiveUnavailableReason =
  | "disabled"
  | "offseason"
  | "source_unreachable"
  | "rate_limited"
  | "schema_changed"
  | "invalid_payload";

export class LiveDataError extends Error {
  constructor(public reason: LiveUnavailableReason, message: string) {
    super(message);
    this.name = "LiveDataError";
  }
}
