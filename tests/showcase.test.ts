import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CAREER_FEATURE, COMPARE_MATCHUPS, LINEUP_FEATURE, MAP_FEATURE, SHOT_FEATURE, SHOT_MATCH_FEATURE, showcasePlayers, type FeaturedSeason } from "../lib/showcase";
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
    check(SHOT_MATCH_FEATURE.a);
    check(SHOT_MATCH_FEATURE.b);
  });
  it("the homepage shooting comparison is the frozen Shot Patterns match for that season", () => {
    const f = read(`shot_patterns/${SHOT_MATCH_FEATURE.a.season}/${SHOT_MATCH_FEATURE.a.id}.json`) as { matches: { id: string; season: number }[] };
    expect(f.matches[0]).toMatchObject({ id: SHOT_MATCH_FEATURE.b.id, season: SHOT_MATCH_FEATURE.b.season });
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
    const sections = Object.values(showcasePlayers());
    const all = sections.flatMap((ids) => [...new Set(ids)]);
    expect(new Set(all).size).toBe(all.length);
  });
});
