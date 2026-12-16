import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { accumulateShots, benchmarkFrom, leagueShotBaseline, newAccumulator, seasonBaselineFrom } from "@/lib/live/seasonShooting";
import { basicFromLines, locationsFrom, qualifiedCount, shotDnaFromLocations, trueShooting } from "@/lib/live/seasonPlayer";
import { viewTarget } from "@/lib/playerViews";
import { SEASON_MAX } from "@/lib/config";
import type { LiveShot, PlayerGameLine } from "@/lib/live/types";

const ROOT = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");

/** The 2025-26 shot files as play-by-play rows: the season-in-progress code must rebuild the published benchmark and baseline. */
function rows2026() {
  const dir = path.join(ROOT, "public/data/shots/2026");
  const out: Record<string, unknown>[] = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".json") || f === "manifest.json") continue;
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    const s: string = d.s;
    for (let i = 0; i < s.length; i += 5) {
      const x = parseInt(s.slice(i, i + 2), 36) - 250, y = parseInt(s.slice(i + 2, i + 4), 36) - 100, flag = s.charCodeAt(i + 4) - 48;
      out.push({ game_id: "0022500001", person_id: d.player_id, is_field_goal: true, shot_result: flag & 1 ? "Made" : "Missed", shot_value: flag & 2 ? 3 : 2, x, y });
    }
  }
  return out;
}

describe("season in progress: shooting context (Phase A)", () => {
  const acc = accumulateShots(rows2026(), newAccumulator());
  it("rebuilds the published 2025-26 Shooting DNA benchmark exactly (same rules as the Python script)", () => {
    const file = JSON.parse(read("public/data/shooting_dna/2026.json"));
    expect(benchmarkFrom(acc, 2026)).toEqual(file);
  });
  it("rebuilds the 2025-26 located-shot league rates the court shows (from the players COURT DNA has shot files for)", () => {
    const b = JSON.parse(read("public/data/shot_baselines.json")).seasons["2026"].shots;
    const mine = leagueShotBaseline(acc, b.trusted_league_fga);
    // the published baseline counts every player in the source; COURT DNA's files cover its own player-seasons (98%)
    expect(mine.attempts / b.attempts).toBeGreaterThan(0.97);
    for (const z of Object.keys(b.zones)) {
      const m = mine.zones[z as keyof typeof mine.zones];
      expect(Math.abs(m.share - b.zones[z].share)).toBeLessThan(0.005);
      expect(Math.abs((m.fg_pct ?? 0) - b.zones[z].fg_pct)).toBeLessThan(0.01);
    }
    const sb = seasonBaselineFrom(mine);
    expect(sb.bands.x3p.share).toBeCloseTo((mine.zones.x3p.attempts + mine.zones.x3d.attempts) / mine.attempts, 4);
  });
  it("counts only regular-season, located field goals; never places a shot without a location", () => {
    const a = accumulateShots([
      { game_id: "0012600001", person_id: "1", is_field_goal: true, shot_result: "Made", shot_value: 2, x: 0, y: 10 },
      { game_id: "0022600001", person_id: "1", is_field_goal: true, shot_result: "Made", shot_value: 2, x: null, y: null },
      { game_id: "0022600001", person_id: "1", is_field_goal: false, shot_result: "Made", shot_value: 1, x: 0, y: 0 },
      { game_id: "0022600001", person_id: "1", is_field_goal: true, shot_result: "Missed", shot_value: 3, x: -230, y: 20 },
    ], newAccumulator());
    expect(a.attempts).toBe(1);
    expect(a.unlocated).toBe(1);
    expect(a.players.get("1")).toEqual({ n: 1, close: 0, mid: 0, three: 1, corner: 1 });
  });
});

const line = (o: Partial<PlayerGameLine>): PlayerGameLine => ({ gameId: "g", playerId: "p", teamId: "t", oppTeamId: null, date: "2026-12-01", home: true, win: true, type: "regular_season",
  min: 30, pts: 20, fgm: 8, fga: 16, fg3m: 2, fg3a: 6, ftm: 2, fta: 2, oreb: 1, dreb: 4, reb: 5, ast: 3, tov: 2, stl: 1, blk: 0, pf: 2, plusMinus: 0, ...o });

describe("season in progress: per-game record", () => {
  it("averages per game and keeps percentages from summed makes and attempts", () => {
    const b = basicFromLines([line({}), line({ pts: 30, fgm: 12, fga: 20, reb: 7 })], 2027, ["GSW"]);
    expect(b.season_label).toBe("2026-27");
    expect(b.g).toBe(2);
    expect(b.basic.pts).toBe(25);
    expect(b.basic.trb).toBe(6);
    expect(b.basic.fg_percent).toBe(0.556);
    expect(trueShooting([line({})])).toBe(0.592);
  });
  it("never treats a missing count as zero", () => {
    expect(basicFromLines([line({}), line({ ast: null })], 2027, ["GSW"]).basic.ast).toBeNull();
  });
  it("labels located shots against the box score like the historical files (exact, partial, differs)", () => {
    const sh = (made: boolean, three = false): LiveShot => ({ gameId: "g", playerId: "p", x: three ? 0 : 0, y: three ? 250 : 5, made, three, distanceFt: null });
    expect(locationsFrom([sh(true), sh(false)], { fga: 2, fgm: 1 }).status).toBe("exact");
    expect(locationsFrom([sh(true)], { fga: 2, fgm: 1 }).status).toBe("partial");
    const more = locationsFrom([sh(true), sh(false), sh(false, true)], { fga: 2, fgm: 1 });
    expect(more.status).toBe("differs");
    expect(more.zones.x3p[0]).toBe(1);
    const dna = shotDnaFromLocations(more);
    expect(dna.percent_fga_from_x3p_range).toBe(0.333);
    expect(dna.fga).toBe(2);
  });
  it("counts qualified players with Style Match's rule (500 minutes and 20 games)", () => {
    const many = Array.from({ length: 20 }, (_, i) => line({ gameId: `g${i}`, min: 25 }));
    expect(qualifiedCount(many)).toBe(1);
    expect(qualifiedCount(many.slice(1))).toBe(0);
  });
});

describe("season in progress: navigation", () => {
  const entry = { seasons: [2024, 2025, SEASON_MAX] };
  it("keeps the season in progress for Career Explorer and the Shot Chart, not for Player DNA", () => {
    const ctx = { live: true };
    expect(viewTarget("career", "curryst01", "Stephen Curry", entry, SEASON_MAX + 1, ctx)).toEqual({ ok: true, href: `/career/curryst01?season=${SEASON_MAX + 1}` });
    expect(viewTarget("shots", "curryst01", "Stephen Curry", entry, SEASON_MAX + 1, ctx)).toEqual({ ok: true, href: `/shots?player=curryst01&season=${SEASON_MAX + 1}` });
    expect(viewTarget("dna", "curryst01", "Stephen Curry", entry, SEASON_MAX + 1, ctx)).toEqual({ ok: true, href: `/player/curryst01/${SEASON_MAX}` });
  });
  it("never offers the season in progress when current-season data is off", () => {
    expect(viewTarget("shots", "curryst01", "Stephen Curry", entry, SEASON_MAX + 1, { live: false })).toEqual({ ok: true, href: `/shots?player=curryst01&season=${SEASON_MAX}` });
  });
});

describe("season in progress: wiring (source checks)", () => {
  it("Shot Profiles opens on his latest completed season unless the season in progress is asked for", () => {
    const src = read("app/shots/page.tsx");
    expect(src).toContain("resolvePlayerSeason(done, qs)");
    expect(src).toContain("data-season-live");
    expect(src).toContain("liveSource=");
  });
  it("Player Evolution keeps its default window and adds the whole season", () => {
    const src = read("components/live/PlayerEvolution.tsx");
    expect(src).toContain("defaultWindow(lines, latest)");
    expect(src).toContain('data-shot-scope="season"');
    expect(src).toContain("data-shots-season-link");
  });
  it("Career Explorer shows the season in progress per game, with the gate note for Playing Style", () => {
    const src = read("app/career/[playerId]/page.tsx");
    expect(src).toContain("data-career-live-gate");
    expect(src).toContain("Per-game averages only");
  });
});
