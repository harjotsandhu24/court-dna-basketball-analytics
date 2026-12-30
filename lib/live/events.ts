import "server-only";
/** Server-side play-by-play reads (range requests on the large game_events file). */
import { readEvents, rethrowFrameworkSignal } from "./sources/llimllib";
import { normalizeShots } from "./normalize";
import { periodScores, shotProfile, type ShotProfile } from "./pbp";
import type { PeriodScore, PlayerGameLine } from "./types";

const SCORE_COLUMNS = ["game_id", "period", "home_score", "away_score"];
const SHOT_COLUMNS = ["game_id", "person_id", "is_field_goal", "shot_result", "shot_value", "shot_distance", "x", "y"];

/** Quarter-by-quarter score for a final game, or null when the play-by-play is missing or doesn't reconcile. */
export async function gamePeriodScores(season: number, gameId: string, final: { home: number; away: number }): Promise<PeriodScore[] | null> {
  try {
    const rows = await readEvents(season, SCORE_COLUMNS, { game_id: { $eq: gameId } });
    return periodScores(rows, final);
  } catch (e) {
    rethrowFrameworkSignal(e);
    return null; // optional enrichment: the game page works without it
  }
}

/** A player's plotted shots for the given appearances, with coverage against the same games' box scores. */
export async function playerShotProfile(season: number, playerId: string, lines: readonly PlayerGameLine[]): Promise<ShotProfile> {
  const rows = await readEvents(season, SHOT_COLUMNS, { person_id: { $eq: playerId } });
  // Only games whose attempts and makes are recorded, so shots and box score cover the same games (never a zero).
  lines = lines.filter((l) => typeof l.fga === "number" && typeof l.fgm === "number");
  const gameIds = new Set(lines.map((l) => l.gameId));
  const { shots, unlocated } = normalizeShots(rows.filter((r) => gameIds.has(String(r.game_id))));
  let unl = 0;
  for (const [k, v] of unlocated) if (k.endsWith(`|${playerId}`)) unl += v;
  const fga = lines.reduce((a, l) => a + (l.fga as number), 0);
  const fgm = lines.reduce((a, l) => a + (l.fgm as number), 0);
  return shotProfile(shots.filter((s) => s.playerId === playerId), { fga, fgm }, unl);
}
