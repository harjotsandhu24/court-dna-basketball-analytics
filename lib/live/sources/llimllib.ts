import "server-only";
/**
 * Adapter for llimllib/nba_data (https://github.com/llimllib/nba_data): free, keyless parquet files built
 * from stats.nba.com and refreshed by the maintainer's pipeline through the night as games finish
 * (every 30 minutes 19:05-11:35 UTC, plus full refreshes at 12:43 and 16:43 UTC).
 *
 * Reads whole current-season files over HTTPS (all are well under 1 MB except the play-by-play, which is
 * read one row group or a few columns at a time). Nothing else in the app knows these column names.
 */
import { asyncBufferFromUrl, parquetReadObjects, type AsyncBuffer } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { LiveDataError } from "../types";
import type { Row, TableName } from "../normalize";

export const PROVIDER_ID = "llimllib";
export const PROVIDER_LABEL = "llimllib/nba_data (stats.nba.com box scores and play-by-play)";
export const DEFAULT_BASE_URL = "https://basketball-data.billmill.org/nba";

const TIMEOUT_MS = 12_000;
const MAX_ATTEMPTS = 3;

export interface SourceMetadata {
  datasets: Record<string, { updated?: string; last_season?: number }>;
}

function baseUrl(): string {
  return (process.env.LIVE_DATA_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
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

export async function readMetadata(): Promise<SourceMetadata> {
  const res = await fetchWithRetry(`${baseUrl()}/metadata.json`);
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
  const res = await fetchWithRetry(tableUrl(table, season));
  const buf = await res.arrayBuffer();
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
