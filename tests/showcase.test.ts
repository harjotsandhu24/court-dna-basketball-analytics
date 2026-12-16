import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CAREER_FEATURE, COMPARE_MATCHUPS, LINEUP_FEATURE, MAP_FEATURE, SHOT_FEATURE, SHOT_MATCH_PRESETS, SHOWCASE_REPEAT_EXCEPTIONS, showcasePlayers, type FeaturedSeason } from "../lib/showcase";
import { POSITIONS } from "../lib/lineupBoard";
import { SEASON_MAX, SEASON_MIN } from "../lib/config";

const DATA = path.join(__dirname, "..", "public", "data");
const read = (p: string) => JSON.parse(fs.readFileSync(path.join(DATA, p), "utf8"));
const pool = new Set((read("similarity_pool.json") as Array<{ player_id: string; season: number }>).map((r) => `${r.player_id}_${r.season}`));
const photos = (() => {
  const ids = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "photos", "nba_ids.json"), "utf8")).map as Record<string, string>;
  const ver = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "photos", "nba_headshots.json"), "utf8")).ids as number[]);
  const hist = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "photos", "historical_headshots.json"), "utf8"));
  return (id: string) => (ids[id] && ver.has(Number(ids[id]))) || id in hist.espn || hist.bbref.includes(id);
})();

function check(f: FeaturedSeason) {
  expect(f.season).toBeGreaterThanOrEqual(SEASON_MIN);
  expect(f.season).toBeLessThanOrEqual(SEASON_MAX);
  const rec = (read(`seasons/${f.season}.json`) as Array<{ player_id: string; team: string; small_sample?: boolean }>).find((r) => r.player_id === f.id);
  expect(rec, `${f.id} ${f.season} exists`).toBeTruthy();
  expect(rec!.team).toBe(f.team);
  expect(rec!.small_sample ?? false).toBe(false);
  expect(pool.has(`${f.id}_${f.season}`), `${f.id} ${f.season} is qualified`).toBe(true);
  expect(photos(f.id), `${f.id} has a verified photo`).toBe(true);
}

describe("homepage showcases", () => {
  it("every featured player-season exists, is qualified, has the stated team and a verified photo", () => {
    for (const m of COMPARE_MATCHUPS) {
      check(m.a);
      check(m.b);
    }
    check(MAP_FEATURE);
    check(CAREER_FEATURE);
    for (const p of LINEUP_FEATURE) check(p);
    check(SHOT_FEATURE);
    for (const p of SHOT_MATCH_PRESETS) {
      check(p.a);
      check(p.b);
    }
  });
  it("each Shooting DNA preset is the frozen Shot Patterns closest season, with the owner-approved percentile", () => {
    const want = [["Tatum & Kyrie", 97], ["Harden & Edwards", 91], ["Giannis & Rondo", 90], ["Kobe & Booker", 98]];
    expect(SHOT_MATCH_PRESETS.map((p) => p.tag)).toEqual(want.map((w) => w[0]));
    SHOT_MATCH_PRESETS.forEach((p, i) => {
      const f = read(`shot_patterns/${p.a.season}/${p.a.id}.json`) as { pct: number; matches: { id: string; season: number; team: string }[] };
      expect(f.matches[0]).toMatchObject({ id: p.b.id, season: p.b.season, team: p.b.team });
      expect(Math.round(f.pct)).toBe(want[i][1]);
      expect(f.pct).toBeGreaterThanOrEqual(90); // "Very similar shot pattern"
    });
  });
  it("the Shot Profiles feature has a real shot file for that exact season", () => {
    const f = read(`shots/${SHOT_FEATURE.season}/${SHOT_FEATURE.id}.json`) as { season: number; attempts: number; makes: number; trusted_fga: number };
    expect(f.season).toBe(SHOT_FEATURE.season);
    expect(f.attempts).toBeGreaterThan(500);
    expect(f.makes).toBeLessThan(f.attempts);
  });
  it("the map feature is on that season's Player Map", () => {
    const g = read(`galaxy/${MAP_FEATURE.season}.json`) as { points: Array<{ player_id: string }> };
    expect(g.points.some((p) => p.player_id === MAP_FEATURE.id)).toBe(true);
  });
  it("the career feature's highlighted season is in his career file", () => {
    const c = read(`career/${CAREER_FEATURE.id}.json`) as Array<{ season: number; team: string }>;
    expect(c.find((s) => s.season === CAREER_FEATURE.season)?.team).toBe(CAREER_FEATURE.team);
  });
  it("the lineup follows Build a Five's slot order", () => {
    expect(LINEUP_FEATURE.map((p) => p.pos)).toEqual(POSITIONS.map((p) => p.code));
  });
  it("no player is featured in two showcase sections", () => {
    // One owner-approved exception (Dec 16): Kobe Bryant in Shooting DNA and Build a Five. Nobody else repeats.
    expect(SHOWCASE_REPEAT_EXCEPTIONS).toEqual(["bryanko01"]);
    const sections = Object.values(showcasePlayers());
    const all = sections.flatMap((ids) => [...new Set(ids)]).filter((id) => !SHOWCASE_REPEAT_EXCEPTIONS.includes(id));
    expect(new Set(all).size).toBe(all.length);
  });
});
