/**
 * Validation and assembly of one season (pure: no network, no clock except the checkedAt it is given).
 *
 * Checks, each recorded as a warning rather than hidden:
 * - duplicate (game, player) or (game, team) rows are kept once;
 * - a game whose player points don't add up to its team's points is marked incomplete (its result, from the
 *   team box score, still stands; its player table is labeled incomplete);
 * - a game the schedule calls final but without a box score yet keeps a null score ("box score pending").
 */
import { normalizeGames, normalizePlayerLines, type Row } from "./normalize";
import { leagueDateOf, addDays } from "./dates";
import type { Freshness, LivePlayer, LiveSeason, LiveTeam, TeamGameLine } from "./types";

export interface RawSeason {
  season: number;
  teams: Map<string, LiveTeam>;
  players: Map<string, LivePlayer>;
  teamLines: TeamGameLine[];
  scheduleRows: readonly Row[];
  gameRows: readonly Row[];
  playerRows: readonly Row[];
}

export interface AssembleOptions {
  provider: string;
  providerLabel: string;
  checkedAt: string;
  datasetUpdated: Record<string, string | null>;
  shotsEnabled: boolean;
  normalizeGames?: typeof normalizeGames;
  normalizePlayerLines?: typeof normalizePlayerLines;
}

/** During the season the source publishes at least daily; older than this with games in between is "delayed". */
export const DELAYED_AFTER_HOURS = 36;

export interface AssembledSeason extends LiveSeason {
  /** Games whose player box score doesn't reconcile with the team box score. */
  incompleteGames: Set<string>;
}

export function assembleSeason(raw: RawSeason, opts: AssembleOptions): AssembledSeason {
  const warnings: string[] = [];

  // team lines: one per (game, team)
  const teamSeen = new Set<string>();
  const teamLines = raw.teamLines.filter((l) => {
    const k = `${l.gameId}|${l.teamId}`;
    if (teamSeen.has(k)) return false;
    teamSeen.add(k);
    return true;
  });
  if (teamLines.length !== raw.teamLines.length) warnings.push(`${raw.teamLines.length - teamLines.length} duplicate team box-score rows were ignored.`);

  const games = (opts.normalizeGames ?? normalizeGames)(raw.scheduleRows, raw.gameRows, teamLines);
  const gamesById = new Map(games.map((g) => [g.id, g]));
  const typeOf = (id: string) => gamesById.get(id)?.type ?? "unknown";

  const playerSeen = new Set<string>();
  const allPlayerLines = (opts.normalizePlayerLines ?? normalizePlayerLines)(raw.playerRows, typeOf);
  const playerLines = allPlayerLines.filter((l) => {
    const k = `${l.gameId}|${l.playerId}`;
    if (playerSeen.has(k)) return false;
    playerSeen.add(k);
    return true;
  });
  if (playerLines.length !== allPlayerLines.length) warnings.push(`${allPlayerLines.length - playerLines.length} duplicate player box-score rows were ignored.`);

  // reconcile player points with team points
  const sums = new Map<string, number | null>();
  for (const l of playerLines) {
    const k = `${l.gameId}|${l.teamId}`;
    const prev = sums.get(k);
    sums.set(k, prev === null || l.pts == null ? null : (prev ?? 0) + l.pts);
  }
  const incompleteGames = new Set<string>();
  for (const t of teamLines) {
    const s = sums.get(`${t.gameId}|${t.teamId}`);
    if (t.pts == null || s == null || s !== t.pts) incompleteGames.add(t.gameId);
  }
  if (incompleteGames.size) warnings.push(`${incompleteGames.size} game(s) have player box scores that don't add up to the team score yet; their player tables are marked incomplete.`);

  const pending = games.filter((g) => g.status === "final" && g.homeScore == null).length;
  if (pending) warnings.push(`${pending} finished game(s) are waiting for their box score.`);

  const finals = games.filter((g) => g.status === "final" && g.homeScore != null).map((g) => g.date).sort();
  const dataThrough = finals.length ? finals[finals.length - 1] : null;

  const updated = opts.datasetUpdated.games ?? opts.datasetUpdated.team_game_logs ?? null;
  const freshness: Freshness = {
    provider: opts.provider,
    providerLabel: opts.providerLabel,
    checkedAt: opts.checkedAt,
    dataThrough,
    datasets: Object.fromEntries(["schedule", "games", "team_game_logs", "player_game_logs", "game_events"].map((k) => [k, { updated: opts.datasetUpdated[k] ?? null }])),
    delayed: isDelayed(updated, opts.checkedAt, games.map((g) => g.date)),
  };

  return {
    season: raw.season,
    teams: raw.teams,
    players: raw.players,
    games,
    gamesById,
    teamLines,
    playerLines,
    capabilities: {
      schedule: games.length > 0,
      scores: teamLines.length > 0,
      playerStats: playerLines.length > 0,
      playByPlay: opts.datasetUpdated.game_events != null,
      shots: opts.shotsEnabled && opts.datasetUpdated.game_events != null,
    },
    freshness,
    warnings,
    incompleteGames,
  };
}

/**
 * Delayed when the source's last publication is more than DELAYED_AFTER_HOURS old AND at least one game was
 * scheduled between then and now (in the off-days of the All-Star break nothing new is expected).
 */
export function isDelayed(updated: string | null, checkedAt: string, gameDates: readonly string[]): boolean {
  if (!updated) return true;
  const age = (Date.parse(checkedAt) - Date.parse(updated)) / 3_600_000;
  if (!Number.isFinite(age) || age <= DELAYED_AFTER_HOURS) return false;
  const from = leagueDateOf(new Date(updated));
  const to = addDays(leagueDateOf(new Date(checkedAt)), -1);
  return gameDates.some((d) => d >= from && d <= to);
}
