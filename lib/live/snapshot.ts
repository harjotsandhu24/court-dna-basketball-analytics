import "server-only";
/**
 * Loads, validates and assembles the current season. Pages call getLiveSeason(); it throws a LiveDataError
 * when data can't be shown. Pages are statically regenerated (ISR), and Next.js keeps serving the last
 * successfully generated page when a regeneration throws, so a failed or partial refresh never replaces
 * good data with blanks. Within one server instance results are memoized for MEMO_MS.
 */
import { leagueDateOf, seasonForDate } from "./dates";
import { normalizePlayers, normalizeTeamLines, normalizeTeams } from "./normalize";
import { assembleSeason, type AssembledSeason, type RawSeason } from "./assemble";
import { LiveDataError } from "./types";
import * as llimllib from "./sources/llimllib";
import { tagForRefresh } from "./refreshTag";

const MEMO_MS = 5 * 60 * 1000;
/** How long this server instance may keep serving its last validated season when a refresh fails. */
export const LAST_GOOD_MAX_MS = 6 * 60 * 60 * 1000;
const memo = new Map<string, { at: number; promise: Promise<AssembledSeason> }>();
const lastGood = new Map<number, { at: number; season: AssembledSeason }>();

export type LiveConfig = { provider: "llimllib" | "off"; shots: boolean };

/**
 * Capability switches. Production is OFF unless LIVE_DATA_PROVIDER is set explicitly (the data's usage rights
 * are unresolved; see docs/live-data.md#rights), so merging can't publish current-season data by accident.
 * Previews and local development default to the free provider. LIVE_DATA_PROVIDER=off always turns it off.
 */
export function liveConfig(env: Record<string, string | undefined> = process.env): LiveConfig {
  const explicit = env.LIVE_DATA_PROVIDER?.trim().toLowerCase();
  const fallback = env.VERCEL_ENV === "production" ? "off" : "llimllib";
  const provider = explicit || fallback;
  return {
    provider: provider === "llimllib" ? "llimllib" : "off",
    shots: (env.LIVE_SHOTS ?? "on").trim().toLowerCase() !== "off",
  };
}

export function liveEnabled(): boolean {
  return liveConfig().provider !== "off";
}

export function currentSeason(now: Date = new Date()): number {
  return seasonForDate(leagueDateOf(now));
}

/** Every caller's page is tagged for refresh, including memoized reads and failures (lib/live/refreshTag.ts). */
export async function getLiveSeason(season: number = currentSeason()): Promise<AssembledSeason> {
  try {
    const s = await loadMemoized(season);
    await tagForRefresh(season, s.freshness.stale);
    return s;
  } catch (e) {
    await tagForRefresh(season, true);
    throw e;
  }
}

/**
 * The in-memory copy is keyed by the source's publication (Jan 2027): a page rebuilt after the source publishes must
 * not reuse data memoized before it. Reading the metadata is a cached request (refetched once its tag is marked stale).
 */
async function loadMemoized(season: number): Promise<AssembledSeason> {
  const cfg = liveConfig();
  if (cfg.provider === "off") throw new LiveDataError("disabled", "Current-season data is turned off on this deployment (LIVE_DATA_PROVIDER=off).");
  llimllib.loadState.servedStale = false;
  let meta: llimllib.SourceMetadata | null = null;
  try {
    meta = await llimllib.readMetadata(season);
  } catch (e) {
    llimllib.rethrowFrameworkSignal(e); // loadSeason retries and reports the failure
  }
  const key = `${season}|${meta ? llimllib.publicationStamp(meta) : ""}`;
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.promise;
  const promise = loadSeason(season, cfg, meta).then(
    (s) => {
      lastGood.set(season, { at: Date.now(), season: s });
      return s;
    },
    (e) => {
      if (memo.get(key)?.promise === promise) memo.delete(key);
      // A failed refresh never replaces validated data with nothing: keep serving the last good season
      // (its own "checked" time is shown, so it can't look fresher than it is).
      const good = lastGood.get(season);
      if (good && Date.now() - good.at < LAST_GOOD_MAX_MS && !(e instanceof LiveDataError && e.reason === "disabled")) {
        console.warn(`[live] refresh failed, serving the last good data from ${new Date(good.at).toISOString()}: ${String((e as Error)?.message ?? e)}`);
        return { ...good.season, freshness: { ...good.season.freshness, stale: true }, warnings: [...good.season.warnings, "The latest refresh failed; showing the last validated data."] };
      }
      throw e;
    },
  );
  for (const k of memo.keys()) if (k.startsWith(`${season}|`)) memo.delete(k);
  memo.set(key, { at: Date.now(), promise });
  return promise;
}

async function loadSeason(season: number, cfg: LiveConfig, known: llimllib.SourceMetadata | null = null): Promise<AssembledSeason> {
  const meta = known ?? (await llimllib.readMetadata(season));
  const gamesMeta = meta.datasets.games;
  if (gamesMeta?.last_season != null && gamesMeta.last_season < season) {
    throw new LiveDataError("offseason", `The source has no ${season - 1}-${String(season).slice(2)} season yet.`);
  }
  const [schedule, games, teamSeasons, playerSeasons, teamLogs, playerLogs] = await Promise.all([
    llimllib.readTable("schedule", season),
    llimllib.readTable("games", season),
    llimllib.readTable("team_seasons", season),
    llimllib.readTable("player_seasons", season),
    llimllib.readTable("team_game_logs", season),
    llimllib.readTable("player_game_logs", season, PLAYER_COLUMNS),
  ]);
  const raw: RawSeason = {
    season,
    teams: normalizeTeams(teamSeasons),
    players: normalizePlayers(playerSeasons),
    teamLines: normalizeTeamLines(teamLogs),
    scheduleRows: schedule,
    gameRows: games,
    playerRows: playerLogs,
  };
  const assembled = assembleSeason(raw, {
    provider: llimllib.PROVIDER_ID,
    providerLabel: llimllib.PROVIDER_LABEL,
    checkedAt: new Date().toISOString(),
    datasetUpdated: Object.fromEntries(Object.entries(meta.datasets).map(([k, v]) => [k, v.updated ?? null])),
    shotsEnabled: cfg.shots,
  });
  if (llimllib.loadState.servedStale) {
    assembled.freshness.stale = true;
    assembled.warnings.push("The data source failed; showing its last files that downloaded completely.");
  }
  return assembled;
}

const PLAYER_COLUMNS = [
  "season", "game_id", "player_id", "team_id", "opp_team_id", "game_date", "home", "win",
  "min", "pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pf", "plus_minus",
];
