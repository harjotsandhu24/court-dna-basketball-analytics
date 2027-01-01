// Jan 2027 (Vercel Hobby budget): live pages are rebuilt only when the source publishes. These guard the two ways that
// could silently break: a page missing its refresh tag (it would then never update), and a completed season's page
// carrying the current tag (it would then be rebuilt on every publication).
import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";

const collected: string[][] = [];
const seen = new Set<string>();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  unstable_cache: (fn: () => Promise<unknown>, key: string[], opts: { tags?: string[] }) => async () => {
    collected.push(opts.tags ?? []);
    const k = key.join("/");
    if (seen.has(k)) return true;
    seen.add(k);
    return fn();
  },
}));

const { tagForRefresh } = await import("../lib/live/refreshTag");
const { publicationStamp } = await import("../lib/cronRefresh");

describe("refresh on publish", () => {
  beforeEach(() => {
    collected.length = 0;
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T12:00:00Z"));
  });
  it("current season pages carry the current tag; completed seasons the archive tag; failures always the current tag", async () => {
    await tagForRefresh(2027);
    await tagForRefresh(undefined);
    await tagForRefresh(2026);
    await tagForRefresh(2026, true);
    expect(collected).toEqual([["live-source"], ["live-source"], ["live-source-archive"], ["live-source"]]);
    vi.useRealTimers();
  });
  it("every getLiveSeason caller is tagged, including memoized reads and failed loads", () => {
    const s = fs.readFileSync("lib/live/snapshot.ts", "utf8");
    expect(s).toMatch(/const s = await loadMemoized\(season\);\n    await tagForRefresh\(season, s\.freshness\.stale\);/);
    expect(s).toMatch(/\} catch \(e\) \{\n    await tagForRefresh\(season, true\);\n    throw e;/);
    expect(s).toMatch(/readMetadata\(season\)/);
    // A page rebuilt after a publication never reuses data memoized before it.
    expect(s).toMatch(/const key = `\$\{season\}\|\$\{meta \? llimllib\.publicationStamp\(meta\) : ""\}`;/);
  });
  it("a publication is identified by every dataset's updated time, in a stable order", () => {
    const a = publicationStamp({ datasets: { games: { updated: "2027-01-01T06:35Z" }, schedule: { updated: "2027-01-01T06:30Z" } } });
    const b = publicationStamp({ datasets: { schedule: { updated: "2027-01-01T06:30Z" }, games: { updated: "2027-01-01T06:35Z" } } });
    const c = publicationStamp({ datasets: { games: { updated: "2027-01-01T07:05Z" }, schedule: { updated: "2027-01-01T06:30Z" } } });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
  it("the check refreshes only for a publication not seen before; the daily run is unconditional and protected", () => {
    const r = fs.readFileSync("app/api/cron/refresh/route.ts", "utf8");
    expect(r).toMatch(/url\.search === "\?check=1"/);
    expect(r).toMatch(/readMetadata\(undefined, true\)/);
    expect(r).toMatch(/\["source-publication", stamp\]/);
    expect(r).toMatch(/if \(!cronAuthorized\(req\.headers\)\) return new Response\("Forbidden", \{ status: 403 \}\);\n  return refresh\("daily"\);/);
    // Scraper-proof: the check is cached at the CDN and any other query string is refused before any work.
    expect(r).toMatch(/"cache-control": "public, max-age=0, s-maxage=240"/);
    expect(r).toMatch(/if \(url\.search && url\.search !== "\?check=1"\) return new Response\("Bad request", \{ status: 400/);
    const wf = fs.readFileSync(".github/workflows/refresh-check.yml", "utf8");
    expect(wf).toMatch(/cron: "\*\/15 \* \* \* \*"/);
    expect(wf).toMatch(/api\/cron\/refresh\?check=1/);
  });
  it("the calendar range follows the current-season tag instead of a six-hour timer", () => {
    expect(fs.readFileSync("lib/live/calendarRange.ts", "utf8")).toMatch(/\{ revalidate: false, tags: \[llimllib\.CURRENT_TAG\] \}/);
  });
});
