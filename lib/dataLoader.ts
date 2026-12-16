/**
 * Client-side data access layer. Nothing here ever loads the full
 * historical dataset -- each function fetches exactly one compact JSON
 * file (one season, one player's career, or the qualified-only similarity
 * pool) and caches it in memory so repeat views within a session don't
 * re-fetch. This is what keeps initial page load fast and the Player Map
 * smooth despite ~9,000 qualified player-seasons existing in total.
 *
 * Caching rule: a successful result is cached forever (the underlying
 * files don't change during a session). A *failed* request is never
 * cached -- the promise is removed from its cache on rejection, so the
 * very next call genuinely retries the fetch instead of replaying the
 * same failure forever. Without this, one transient network blip would
 * permanently break that piece of data until a full page reload.
 */
import { displayArchetype } from "./archetypeRules";
import type {
  PlayerSeasonRecord,
  PlayersIndex,
  GalaxySeasonData,
  DatasetMeta,
  BasicSeason,
  SeasonBenchmarks,
  CareerExplain,
  SeasonAverages,
} from "./types";
import type { SimilarityPoolEntry } from "./similarity";
import type { SeasonBaseline } from "./shotZones";
import type { ShotBaseline } from "./shotLocations";
import { DataError } from "./loadState";
import { latinHomoglyphs } from "./latinName";

export interface ShotBaselines {
  source: string;
  season_type: string;
  population: string;
  min_minutes: number;
  attempts_are_estimates: boolean;
  seasons: Record<string, SeasonBaseline & { shots?: ShotBaseline }>;
}

const seasonCache = new Map<number, Promise<PlayerSeasonRecord[]>>();
const careerCache = new Map<string, Promise<PlayerSeasonRecord[]>>();
const galaxyCache = new Map<number, Promise<GalaxySeasonData>>();
let playersIndexPromise: Promise<PlayersIndex> | null = null;
let similarityPoolPromise: Promise<SimilarityPoolEntry[]> | null = null;
let metaPromise: Promise<DatasetMeta> | null = null;

async function fetchJson<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path);
  } catch {
    // Network-level failure (offline, DNS, CORS, etc.) -- normalize to the
    // same Error shape as an HTTP error so callers have one thing to check.
    throw new DataError(`Failed to load ${path}: network error`, "network");
  }
  if (!res.ok) {
    // 404 means the file doesn't exist (a link to a player or season that isn't in the data): retrying can't help.
    throw new DataError(`Failed to load ${path}: ${res.status}`, res.status === 404 ? "not-found" : "http", res.status);
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new DataError(`Failed to load ${path}: unreadable response`, "parse", res.status);
  }
}

/** Wraps a cache-populating fetch so a rejection evicts its own cache
 * entry before the rejection propagates to the caller -- the next call
 * for the same key then genuinely retries rather than returning the same
 * dead promise. Generic over the Map's key type so it works for the
 * numeric (season/galaxy) and string (career) caches alike. */
function cachedFetch<K, T>(cache: Map<K, Promise<T>>, key: K, path: string): Promise<T> {
  if (!cache.has(key)) {
    const p = fetchJson<T>(path).catch((err) => {
      cache.delete(key);
      throw err;
    });
    cache.set(key, p);
  }
  return cache.get(key)!;
}

/** Same eviction-on-failure behavior for the three singleton (non-keyed)
 * resources, via a getter/setter pair for the module-level promise. */
function cachedSingleton<T>(get: () => Promise<T> | null, set: (p: Promise<T> | null) => void, path: string): Promise<T> {
  const existing = get();
  if (existing) return existing;
  const p = fetchJson<T>(path).catch((err) => {
    set(null);
    throw err;
  });
  set(p);
  return p;
}

export function loadSeason(season: number): Promise<PlayerSeasonRecord[]> {
  return cachedFetch(seasonCache, season, `/data/seasons/${season}.json`);
}

export function loadCareer(playerId: string): Promise<PlayerSeasonRecord[]> {
  return cachedFetch(careerCache, playerId, `/data/career/${playerId}.json`);
}

/** Seasons he played that are under the analytics' 250-minute floor: box-score lines only (scripts/build_career_basic.py). */
let careerBasicIndexPromise: Promise<string[]> | null = null;
const careerBasicCache = new Map<string, Promise<BasicSeason[]>>();
export async function loadCareerBasic(playerId: string): Promise<BasicSeason[]> {
  const ids = await cachedSingleton(() => careerBasicIndexPromise, (p) => { careerBasicIndexPromise = p; }, "/data/career_basic/index.json");
  if (!ids.includes(playerId)) return [];
  return cachedFetch(careerBasicCache, playerId, `/data/career_basic/${playerId}.json`);
}

/** The season scoring baseline (scripts/build_season_benchmarks.py). */
let benchmarksPromise: Promise<SeasonBenchmarks> | null = null;
export function loadSeasonBenchmarks(): Promise<SeasonBenchmarks> {
  return cachedSingleton(() => benchmarksPromise, (p) => { benchmarksPromise = p; }, "/data/season_benchmarks.json");
}

/** Measured stats and eligible-player ranks behind the archetype explanations (scripts/build_career_explain.py). */
const careerExplainCache = new Map<string, Promise<CareerExplain>>();
export function loadCareerExplain(playerId: string): Promise<CareerExplain> {
  return cachedFetch(careerExplainCache, playerId, `/data/career_explain/${playerId}.json`);
}

/** Each season's eligible-player averages (arithmetic means; scripts/build_career_explain.py). */
let averagesPromise: Promise<SeasonAverages> | null = null;
export function loadSeasonAverages(): Promise<SeasonAverages> {
  return cachedSingleton(() => averagesPromise, (p) => { averagesPromise = p; }, "/data/season_averages.json");
}

export interface CareerView {
  records: PlayerSeasonRecord[];
  basic: BasicSeason[];
  /** null when the baseline file can't be loaded: the timeline then simply has no reference line. */
  benchmarks: SeasonBenchmarks | null;
  /** null when it can't be loaded: the archetype reasons then show no numbers rather than unsupported ones. */
  explain: CareerExplain | null;
  /** null when it can't be loaded: comparisons then show no average rather than an unsupported one. */
  averages: SeasonAverages | null;
}
/** Everything Career Explorer shows. Only the career file is required; the extras degrade to "not shown". */
export async function loadCareerView(playerId: string): Promise<CareerView> {
  const [records, basic, benchmarks, explain, averages] = await Promise.all([
    loadCareer(playerId),
    loadCareerBasic(playerId).catch(() => [] as BasicSeason[]),
    loadSeasonBenchmarks().catch(() => null),
    // Only for a player who exists (the career file loads), so an unknown id doesn't request a missing file.
    loadCareer(playerId).then(() => loadCareerExplain(playerId)).catch(() => null),
    loadSeasonAverages().catch(() => null),
  ]);
  return { records, basic, benchmarks, explain, averages };
}

export function loadGalaxy(season: number): Promise<GalaxySeasonData> {
  return cachedFetch(galaxyCache, season, `/data/galaxy/${season}.json`);
}

export function loadPlayersIndex(): Promise<PlayersIndex> {
  return cachedSingleton(() => playersIndexPromise, (p) => { playersIndexPromise = p; }, "/data/players_index.json");
}

let shownPoolPromise: Promise<SimilarityPoolEntry[]> | null = null;
/** The similarity pool with each season's archetype as shown ("Scoring Big" for the scoring-based Big fallback; see
 *  displayArchetype). Display only: vectors and every other field are untouched, so similarity is unchanged. */
export function loadSimilarityPool(): Promise<SimilarityPoolEntry[]> {
  const raw = cachedSingleton(() => similarityPoolPromise, (p) => { similarityPoolPromise = p; }, "/data/similarity_pool.json");
  if (!shownPoolPromise) {
    shownPoolPromise = raw.then((pool) => pool.map((e) => (e.archetype === "Interior Scorer" ? { ...e, archetype: displayArchetype(e) } : e)));
    shownPoolPromise.catch(() => { shownPoolPromise = null; });
  }
  return shownPoolPromise;
}

export function loadMeta(): Promise<DatasetMeta> {
  return cachedSingleton(() => metaPromise, (p) => { metaPromise = p; }, "/data/meta.json");
}

export async function findPlayerSeason(playerId: string, season: number): Promise<PlayerSeasonRecord | null> {
  const seasonData = await loadSeason(season);
  return seasonData.find((r) => r.player_id === playerId) ?? null;
}

/** Diacritic/case-insensitive normalization shared by every search below. */
function normalize(s: string): string {
  return latinHomoglyphs(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export interface PlayerSearchResult {
  id: string;
  name: string;
  latest_team: string;
  /** How the query matched -- used for ranking (exact beats prefix beats
   * substring); can drive UI emphasis if useful. */
  matchType: "exact" | "prefix" | "substring";
}

/** Diacritic-insensitive, case-insensitive search over the players index,
 * ranked exact match first, then "starts with" (including per-word, so
 * "james" ranks "LeBron James" as a prefix hit via its second word), then
 * "contains anywhere" -- each tier alphabetical within itself. "jokic"
 * matches "Nikola Jokić". */
export function searchPlayers(index: PlayersIndex, query: string, limit = 20): PlayerSearchResult[] {
  const q = normalize(query.trim());
  if (!q) return [];
  // "dam lil" finds Damian Lillard: every typed word starts some word of the name.
  const qWords = q.split(/\s+/).filter(Boolean);

  const exact: PlayerSearchResult[] = [];
  const prefix: PlayerSearchResult[] = [];
  const substring: PlayerSearchResult[] = [];

  for (const [id, entry] of Object.entries(index)) {
    const n = normalize(entry.name);
    const words = n.split(/\s+/);
    if (n === q) {
      exact.push({ id, name: entry.name, latest_team: entry.latest_team, matchType: "exact" });
    } else if (n.startsWith(q) || words.some((w) => w.startsWith(q)) || qWords.length > 1 && qWords.every((t) => words.some((w) => w.startsWith(t)))) {
      prefix.push({ id, name: entry.name, latest_team: entry.latest_team, matchType: "prefix" });
    } else if (n.includes(q)) {
      substring.push({ id, name: entry.name, latest_team: entry.latest_team, matchType: "substring" });
    }
  }

  const byName = (a: PlayerSearchResult, b: PlayerSearchResult) => a.name.localeCompare(b.name);
  exact.sort(byName);
  prefix.sort(byName);
  substring.sort(byName);

  return [...exact, ...prefix, ...substring].slice(0, limit);
}

/** Given a player and a target season, returns that season if the player
 * has a qualified record there, otherwise the nearest qualified season
 * (ties broken toward the more recent one). Returns null only if the
 * player has no qualified seasons at all. Used anywhere a player might be
 * selected while viewing a season they didn't qualify in (e.g. Player Map
 * search) so the UI can switch to a real season rather than show nothing. */
export function nearestQualifiedSeason(entry: { qualified_seasons: number[] }, targetSeason: number): number | null {
  return nearestSeasonIn(entry.qualified_seasons, targetSeason);
}

/** Same rule as `nearestQualifiedSeason`, over any season list (the lineup
 * passes every display-eligible season). */
export function nearestSeasonIn(seasons: number[], targetSeason: number): number | null {
  if (seasons.length === 0) return null;
  if (seasons.includes(targetSeason)) return targetSeason;
  let best = seasons[0];
  let bestDist = Math.abs(best - targetSeason);
  for (const s of seasons) {
    const dist = Math.abs(s - targetSeason);
    if (dist < bestDist || (dist === bestDist && s > best)) {
      best = s;
      bestDist = dist;
    }
  }
  return best;
}

let shotBaselinesPromise: Promise<ShotBaselines> | null = null;
/** The season in progress's baseline, built from its located shots on the server (lib/live/seasonShooting.ts) and
 *  added before its court is drawn; completed seasons always come from the file. */
const extraBaselines = new Map<string, ShotBaselines["seasons"][string]>();
export function addSeasonBaseline(season: number, b: ShotBaselines["seasons"][string]): void {
  extraBaselines.set(String(season), b);
}
export function loadShotBaselines(): Promise<ShotBaselines> {
  const base = cachedSingleton(() => shotBaselinesPromise, (p) => { shotBaselinesPromise = p; }, "/data/shot_baselines.json");
  if (!extraBaselines.size) return base;
  return base.then((b) => ({ ...b, seasons: { ...b.seasons, ...Object.fromEntries(extraBaselines) } }));
}
