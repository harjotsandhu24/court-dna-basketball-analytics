// Jan 2027: the Vercel Hobby account was paused after a two-day spike (3.3M CDN requests, 12h 20m Active CPU, 500K ISR
// writes, 9.6 GB origin transfer). These guard the fixes so the budget can't quietly regress.
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { execSync } from "node:child_process";
import { isArchiveSeasonUrl } from "../lib/live/sources/llimllib";
import { cronAuthorized, REFRESH_TAGS } from "../lib/cronRefresh";
import { AI_AND_SCRAPER_BOTS, currentSeasonAllows } from "../lib/robotsRules";

const src = (p: string) => fs.readFileSync(p, "utf8");

describe("Hobby budget", () => {
  it("no route prefetches automatically: every Link goes through AppLink (prefetch off unless asked)", () => {
    const direct = execSync(`grep -rln 'from "next/link"' app components lib || true`).toString().trim().split("\n").filter(Boolean);
    expect(direct).toEqual(["components/AppLink.tsx"]);
    expect(src("components/AppLink.tsx")).toMatch(/prefetch = false/);
  });
  it("career and player season pages (and their share images) render once per address, not on every request", () => {
    for (const p of ["app/career/[playerId]/layout.tsx", "app/player/[playerId]/[season]/layout.tsx", "app/career/[playerId]/opengraph-image.tsx", "app/player/[playerId]/[season]/opengraph-image.tsx"]) {
      expect(src(p)).toMatch(/export const dynamic = "force-static";/);
      expect(src(p)).toMatch(/export const revalidate = false;/);
      expect(src(p)).toMatch(/export function generateStaticParams\(\) \{\n  return \[\];/);
    }
  });
  it("live pages are rebuilt only when the source publishes (home and the portfolio feed hourly); daily cron backstop", () => {
    for (const p of ["app/daily/[date]/page.tsx", "app/game/[gameId]/page.tsx", "app/players/[playerKey]/current/page.tsx", "app/api/daily/calendar/[season]/route.ts", "app/api/live/shots/[playerKey]/[window]/route.ts", "app/api/live/game-shooting/[gameId]/[playerId]/route.ts", "app/api/live/season/[playerId]/route.ts"]) expect(src(p)).toMatch(/export const revalidate = false;/);
    for (const p of ["app/page.tsx", "app/api/daily/featured/route.ts"]) expect(src(p)).toMatch(/export const revalidate = 3600;/);
    const cron = JSON.parse(src("vercel.json")).crons;
    expect(cron).toEqual([{ path: "/api/cron/refresh", schedule: "15 13 * * *" }]);
    expect(REFRESH_TAGS).toEqual(["live-source", "season-shooting", "style-match"]);
    expect(src("app/api/cron/refresh/route.ts")).toMatch(/revalidateTag\(tag, "max"\)/);
  });
  it("the unconditional refresh only answers Vercel's cron", () => {
    const h = (o: Record<string, string>) => new Headers(o);
    expect(cronAuthorized(h({ authorization: "Bearer s3" }), "s3")).toBe(true);
    expect(cronAuthorized(h({ authorization: "Bearer nope", "user-agent": "vercel-cron/1.0" }), "s3")).toBe(false);
    expect(cronAuthorized(h({ "user-agent": "vercel-cron/1.0" }), undefined)).toBe(true);
    expect(cronAuthorized(h({ "user-agent": "curl/8" }), undefined)).toBe(false);
  });
  it("completed seasons' source files are kept; the current season is re-checked hourly", () => {
    const jan = new Date("2027-01-01T12:00:00Z"), nov = new Date("2026-11-01T12:00:00Z");
    expect(isArchiveSeasonUrl("https://x/nba/stats/player_game_logs/season=2026/data.parquet", jan)).toBe(true);
    expect(isArchiveSeasonUrl("https://x/nba/stats/player_game_logs/season=2027/data.parquet", jan)).toBe(false);
    expect(isArchiveSeasonUrl("https://x/nba/stats/player_game_logs/season=2027/data.parquet", nov)).toBe(false);
    expect(isArchiveSeasonUrl("https://x/nba/stats/player_game_logs/season=1997/data.parquet", nov)).toBe(true);
    expect(src("lib/live/sources/llimllib.ts")).toMatch(/export const SOURCE_REVALIDATE_SECONDS = 3600;/);
  });
  it("robots: AI and scraper bots out; APIs, QA, query strings and archive games/dates not crawled; this season stays open", () => {
    expect(AI_AND_SCRAPER_BOTS).toEqual(expect.arrayContaining(["GPTBot", "ClaudeBot", "CCBot", "Bytespider", "Amazonbot", "PerplexityBot", "meta-externalagent"]));
    expect(currentSeasonAllows(new Date("2027-01-01T00:00:00Z"))).toEqual(["/game/00226", "/game/00426", "/game/00526", "/daily/2026-1", "/daily/2027-"]);
    expect(currentSeasonAllows(new Date("2027-11-01T00:00:00Z"))).toEqual(["/game/00227", "/game/00427", "/game/00527", "/daily/2027-1", "/daily/2028-"]);
    const r = src("app/robots.ts");
    for (const d of ['"/api/"', '"/qa/"', '"/*?*"', '"/game/"', '"/daily/"']) expect(r).toContain(d);
  });
  it("historical showcases load their data only as the reader approaches", () => {
    const s = src("components/home/HistoricalShowcases.tsx");
    expect(s.match(/<WhenNear /g)?.length).toBe(4);
    expect(src("components/home/WhenNear.tsx")).toMatch(/rootMargin: "1200px 0px"/);
  });
});
