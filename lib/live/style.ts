import "server-only";
/**
 * Current-season Style Match: reads the season's games and play-by-play shots, then builds the dated
 * snapshots (lib/style/season.ts).
 *
 * Refresh and failure behavior:
 * - The result is held in Next.js's shared Data Cache (on Vercel, shared by every server instance) for
 *   STYLE_REVALIDATE_SECONDS. After that the cached result keeps being served while one recomputation runs.
 * - If that recomputation fails (source down, schema change, a snapshot that fails its checks), Next.js keeps
 *   serving the previous cached result and doesn't replace it. So a failed nightly update leaves the last
 *   verified snapshots in place on every instance. That behavior was read from next/dist unstable-cache and
 *   is exercised by docs/qa/court-dna-2/style-match/fallback.
 * - Nothing is written anywhere else: snapshots are rebuilt from the dated game logs, so recomputing is
 *   idempotent and needs no database.
 */
import { unstable_cache } from "next/cache";
import { leagueDateOf } from "./dates";
import { getLiveSeason, currentSeason, liveEnabled } from "./snapshot";
import * as llimllib from "./sources/llimllib";
import { LiveDataError } from "./types";
import { computeStyleSeason, StyleDataError, STYLE_MODEL_VERSION, type ScheduledGame, type StyleSeason } from "../style/season";
import { playerGames, teamGames, shotGames, PLAYER_GAME_COLUMNS, TEAM_GAME_COLUMNS, SHOT_EVENT_COLUMNS, isRegularSeasonGame } from "../style/llimllibRows";
import type { ShotGameRow } from "../style/features";

/** Nightly data is the requirement; six hours keeps the result within a morning of the source's last run.
 *  STYLE_CACHE_SECONDS overrides it (used by the fallback test to make refreshes happen within minutes). */
export const STYLE_REVALIDATE_SECONDS = Number(process.env.STYLE_CACHE_SECONDS) > 0 ? Number(process.env.STYLE_CACHE_SECONDS) : 6 * 60 * 60;
const SIZE_WARN_BYTES = 1.8 * 1024 * 1024;

async function computeFromSource(season: number): Promise<StyleSeason> {
  const live = await getLiveSeason(season);
  const meta = await llimllib.readMetadata();
  const stamp = (k: string) => meta.datasets[k]?.updated ?? "unknown";
  const dataVersion = `pgl ${stamp("player_game_logs")} · tgl ${stamp("team_game_logs")} · events ${stamp("game_events")}`;
  const [pgl, tgl] = await Promise.all([
    llimllib.readTable("player_game_logs", season, PLAYER_GAME_COLUMNS),
    llimllib.readTable("team_game_logs", season, TEAM_GAME_COLUMNS),
  ]);
  const acc = new Map<string, ShotGameRow>();
  await llimllib.readSeasonShots(season, SHOT_EVENT_COLUMNS, (rows) => void shotGames(rows, acc));
  const schedule: ScheduledGame[] = live.games.filter((g) => isRegularSeasonGame(g.id)).map((g) => ({ gameId: g.id, date: g.date, status: g.status }));
  try {
    const result = computeStyleSeason({
      season,
      playerGames: playerGames(pgl).rows,
      teamGames: teamGames(tgl).rows,
      shotGames: [...acc.values()],
      schedule,
      today: leagueDateOf(new Date()),
      dataVersion,
      computedAt: new Date().toISOString(),
    });
    const bytes = JSON.stringify(result).length;
    if (bytes > SIZE_WARN_BYTES) console.warn(`[style] result is ${(bytes / 1048576).toFixed(2)} MB; the Data Cache limit is 2 MB`);
    return result;
  } catch (e) {
    if (e instanceof StyleDataError) throw new LiveDataError("invalid_payload", e.message);
    throw e;
  }
}

const cached = unstable_cache(computeFromSource, ["style-season", STYLE_MODEL_VERSION], { revalidate: STYLE_REVALIDATE_SECONDS, tags: ["style-match"] });

export type StyleLoad = { ok: true; style: StyleSeason } | { ok: false; reason: string };

/** Never throws (except Next.js signals): pages render a plain "not available" note instead. */
export async function loadStyle(season: number = currentSeason()): Promise<StyleLoad> {
  if (!liveEnabled()) return { ok: false, reason: "disabled" };
  try {
    return { ok: true, style: await cached(season) };
  } catch (e) {
    llimllib.rethrowFrameworkSignal(e);
    console.error(`[style] ${String((e as Error)?.message ?? e)}`);
    return { ok: false, reason: e instanceof LiveDataError ? e.reason : "source_unreachable" };
  }
}

/** Completed seasons can be replayed (preview and development only) to check the feature against real data. */
export function styleReplayEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV !== "production" && (env.STYLE_REPLAY ?? "on").toLowerCase() !== "off";
}
