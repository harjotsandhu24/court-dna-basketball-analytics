import "server-only";
/**
 * Adapter for llimllib/nba_data (https://github.com/llimllib/nba_data): free, keyless parquet files built
 * from stats.nba.com and refreshed by the maintainer's pipeline through the night as games finish
 * (every 30 minutes 19:05-11:35 UTC, plus full refreshes at 12:43 and 16:43 UTC).
 *
 * Reads whole current-season files over HTTPS (all are well under 1 MB except the play-by-play, which is
 * read one row group or a few columns at a time). Nothing else in the app knows these column names.
 */
import { asyncBufferFromUrl, parquetMetadata, parquetReadObjects, type AsyncBuffer } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { LiveDataError } from "../types";
import type { Row, TableName } from "../normalize";

export const PROVIDER_ID = "llimllib";
export const PROVIDER_LABEL = "llimllib/nba_data (stats.nba.com box scores and play-by-play)";
export const DEFAULT_BASE_URL = "https://basketball-data.billmill.org/nba";

const TIMEOUT_MS = 12_000;
const MAX_ATTEMPTS = 3;
/**
 * Whole-file reads go through Next.js's shared Data Cache (on Vercel it is shared by every server instance and
 * survives instance changes). A cached copy is served while it is refreshed in the background, and it is only
 * replaced by a successful response, so an upstream outage keeps serving the last good files. Entries over
 * 2 MB are not cached by Next.js; the largest file (player game logs) is ~0.5 MB in late November and is
 * projected at ~1.8 MB by the end of a season, so a warning is logged above 1.8 MB.
 */
export const SOURCE_REVALIDATE_SECONDS = 3600;
const CACHE_WARN_BYTES = 1.8 * 1024 * 1024;
/**
 * Jan 2027 (Vercel Hobby budget): the current season's files are re-checked at most hourly (they change every 30 minutes
 * overnight; DNA Daily is a next-morning edition, and a daily job also refreshes everything after the source's 12:43 UTC
 * full rebuild). A completed season's files never change, so they are kept until the next deployment instead of being
 * downloaded again every 15 minutes.
 */
export function isArchiveSeason(season: number, now: Date = new Date()): boolean {
  // The NBA season ending in year Y is keyed Y; it is complete once October of Y has arrived.
  const current = now.getUTCMonth() >= 9 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  return season < current;
}
export function isArchiveSeasonUrl(url: string, now: Date = new Date()): boolean {
  const m = /season=(\d{4})/.exec(url);
  return !!m && isArchiveSeason(Number(m[1]), now);
}
/** Tag for current-season data: marked stale when the source publishes (app/api/cron/refresh). */
export const CURRENT_TAG = "live-source";
/** Tag for completed seasons: never marked stale, so those pages stay cached until the next deployment. */
export const ARCHIVE_TAG = "live-source-archive";
const ARCHIVE_INIT = { next: { revalidate: false, tags: [ARCHIVE_TAG] } } as RequestInit;
const cached = (url = ""): RequestInit =>
  (isArchiveSeasonUrl(url) ? ARCHIVE_INIT : { next: { revalidate: SOURCE_REVALIDATE_SECONDS, tags: [CURRENT_TAG] } }) as RequestInit;

export interface SourceMetadata {
  datasets: Record<string, { updated?: string; first_season?: number; last_season?: number }>;
}

/**
 * Identifies one publication of the source: every dataset's "updated" time, in a stable order. A new value means new
 * data; the same value means nothing changed.
 */
export function publicationStamp(meta: SourceMetadata): string {
  return Object.keys(meta.datasets)
    .sort()
    .map((k) => `${k}=${meta.datasets[k]?.updated ?? ""}`)
    .join("|");
}

/**
 * LIVE_DATA_BASE_URL exists so QA can point a local build at the synthetic fixture source. A deployed site never
 * follows it in production, and never to a local or non-https address on a preview, so test data cannot reach a
 * public page through configuration.
 */
export function baseUrl(env: Record<string, string | undefined> = process.env): string {
  const override = env.LIVE_DATA_BASE_URL?.trim();
  const deployed = !!env.VERCEL || !!env.VERCEL_ENV;
  const allowed =
    !!override &&
    (!deployed ||
      (env.VERCEL_ENV !== "production" && /^https:\/\//i.test(override) && !/^https:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(override)));
  return (allowed ? override! : DEFAULT_BASE_URL).replace(/\/$/, "");
}

export function tableUrl(table: TableName, season: number): string {
  return `${baseUrl()}/stats/${table}/season=${season}/data.parquet`;
}

/** fetch with a deadline, bounded retries, Retry-After on 429 and jittered backoff on 5xx / network errors. */
export async function fetchWithRetry(url: string, init: RequestInit = {}, attempts = MAX_ATTEMPTS, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))): Promise<Response> {
  let lastError: unknown = null;
  for (let i = 0; i < attempts; i++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      // No cache option: pages are statically regenerated (ISR) on the route's revalidate interval. "no-store"
      // here would make every live page dynamic.
      const res = await fetch(url, { ...init, signal: ctl.signal });
      if (res.ok || res.status === 206) return res;
      if (res.status === 404) throw new LiveDataError("invalid_payload", `Not found: ${url}`);
      if (res.status === 401 || res.status === 403) throw new LiveDataError("source_unreachable", `Access refused (${res.status}) for ${url}`);
      if (res.status === 429) {
        const after = Number(res.headers.get("retry-after"));
        lastError = new LiveDataError("rate_limited", `Rate limited by source (${url})`);
        if (i < attempts - 1) await sleep(Math.min(Number.isFinite(after) && after > 0 ? after * 1000 : 2000, 10_000));
        continue;
      }
      lastError = new LiveDataError("source_unreachable", `Source returned ${res.status} for ${url}`);
    } catch (e) {
      rethrowFrameworkSignal(e);
      if (e instanceof LiveDataError && e.reason !== "source_unreachable") throw e;
      if (e instanceof LiveDataError && /Access refused/.test(e.message)) throw e;
      lastError = e;
    } finally {
      clearTimeout(timer);
    }
    if (i < attempts - 1) await sleep(400 * 2 ** i + Math.floor(Math.random() * 250));
  }
  if (lastError instanceof LiveDataError) throw lastError;
  throw new LiveDataError("source_unreachable", `Could not reach the data source: ${String((lastError as Error)?.message ?? lastError)}`);
}

/**
 * Next.js signals (dynamic-usage bailouts, notFound, redirects) are thrown as errors carrying a `digest`;
 * they must reach the framework untouched, never be reported as a data-source failure.
 */
export function rethrowFrameworkSignal(e: unknown): void {
  const digest = (e as { digest?: unknown } | null)?.digest;
  if (typeof digest === "string" && /^(DYNAMIC_SERVER_USAGE|NEXT_|BAILOUT_TO_CLIENT_SIDE_RENDERING)/.test(digest)) throw e;
}

/**
 * Set when any file in the current load came from the cache because the source failed. Reset by the caller
 * (lib/live/snapshot.ts) before each load; surfaced as a "latest update failed" notice.
 */
export const loadState = { servedStale: false };

/**
 * A cached-or-network fetch. When the source fails (unreachable, 5xx, rate limited), Next.js does not fall back
 * to its cached copy by itself (it returns the failed response), so this asks the Data Cache explicitly for
 * the last good copy. Only successful responses are stored, so that copy is the last file that downloaded
 * completely.
 */
async function fetchSourceFile(url: string, init: RequestInit = cached(url)): Promise<Response> {
  try {
    return await fetchWithRetry(url, init);
  } catch (e) {
    rethrowFrameworkSignal(e);
    if (!(e instanceof LiveDataError) || (e.reason !== "source_unreachable" && e.reason !== "rate_limited")) throw e;
    try {
      // Same cache key as the normal read (Next.js keys on URL, method, headers and the `cache` field, not on
      // `next.revalidate`), but with revalidation off so a stored entry is returned without a network request.
      const res = await fetch(url, { next: { revalidate: false, tags: ["live-source"] } } as RequestInit);
      if (res.ok) {
        loadState.servedStale = true;
        console.warn(`[live] source failed (${e.message}); using the last cached copy of ${url}`);
        return res;
      }
    } catch (inner) {
      rethrowFrameworkSignal(inner);
    }
    throw e;
  }
}

/**
 * A completed season's page reads the metadata under the archive tag, so refreshing the current season never
 * regenerates it. `fresh` skips every cache (the refresh job's check for newly published data).
 */
export async function readMetadata(season?: number, fresh = false): Promise<SourceMetadata> {
  const url = `${baseUrl()}/metadata.json`;
  const init = fresh ? ({ cache: "no-store" } as RequestInit) : season != null && isArchiveSeason(season) ? ARCHIVE_INIT : cached(url);
  const res = fresh ? await fetchWithRetry(url, init) : await fetchSourceFile(url, init);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new LiveDataError("invalid_payload", "Source metadata is not valid JSON");
  }
  if (!body || typeof body !== "object" || typeof (body as SourceMetadata).datasets !== "object") throw new LiveDataError("schema_changed", "Source metadata has no datasets");
  return body as SourceMetadata;
}

/** Whole small file into memory, then parsed. */
export async function readTable(table: TableName, season: number, columns?: string[]): Promise<Row[]> {
  const res = await fetchSourceFile(tableUrl(table, season));
  const buf = await res.arrayBuffer();
  if (buf.byteLength > CACHE_WARN_BYTES) console.warn(`[live] ${table} is ${(buf.byteLength / 1048576).toFixed(2)} MB; Next.js does not cache responses over 2 MB`);
  return parseParquet(buf, columns);
}

export async function parseParquet(file: ArrayBuffer | AsyncBuffer, columns?: string[]): Promise<Row[]> {
  try {
    return (await parquetReadObjects({ file, columns, compressors })) as Row[];
  } catch (e) {
    rethrowFrameworkSignal(e);
    const msg = String((e as Error)?.message ?? e);
    if (/column/i.test(msg) && /not found|missing|unknown/i.test(msg)) throw new LiveDataError("schema_changed", msg);
    throw new LiveDataError("invalid_payload", `Could not read parquet: ${msg}`);
  }
}

/** Range-read reader for the large play-by-play file: only the footer and the row groups a filter needs. */
export async function readEvents(season: number, columns: string[], filter?: Record<string, unknown>): Promise<Row[]> {
  const url = tableUrl("game_events", season);
  const file = await asyncBufferFromUrl({ url });
  try {
    return (await parquetReadObjects({ file, columns, compressors, filter: filter as never })) as Row[];
  } catch (e) {
    rethrowFrameworkSignal(e);
    throw new LiveDataError("invalid_payload", `Could not read play-by-play: ${String((e as Error)?.message ?? e)}`);
  }
}

/**
 * Field-goal rows of a whole season's play-by-play, aggregated per player-game while reading, one row group at
 * a time, so memory stays flat as the file grows (about 11 MB and 1.3 million rows by the end of a season).
 * One full GET: fewer requests to the source than per-column range reads. Not stored in the Data Cache (over
 * its 2 MB limit); the computed Style Match result is cached instead (lib/live/style.ts).
 */
export async function readSeasonShots(season: number, columns: string[], onRows: (rows: Row[]) => void): Promise<void> {
  const res = await fetchWithRetry(tableUrl("game_events", season));
  const buf = await res.arrayBuffer();
  try {
    const metadata = parquetMetadata(buf);
    let start = 0;
    for (const rg of metadata.row_groups) {
      const end = start + Number(rg.num_rows);
      const rows = (await parquetReadObjects({ file: buf, metadata, columns, compressors, rowStart: start, rowEnd: end })) as Row[];
      onRows(rows);
      start = end;
    }
  } catch (e) {
    rethrowFrameworkSignal(e);
    const msg = String((e as Error)?.message ?? e);
    if (/column/i.test(msg) && /not found|missing|unknown/i.test(msg)) throw new LiveDataError("schema_changed", msg);
    throw new LiveDataError("invalid_payload", `Could not read play-by-play: ${msg}`);
  }
}
