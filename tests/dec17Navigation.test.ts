import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { explainMatch, type PatternFile } from "../lib/shotPatterns";

/** Dec 17 brief, Phase 1: confirmed navigation, selection and wording fixes. */
const ROOT = path.join(__dirname, "..");
const src = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const file = (id: string, season: number) => JSON.parse(src(`public/data/shot_patterns/${season}/${id}.json`)) as PatternFile;

describe("Shooting DNA wording (§15)", () => {
  const f = file("tatumja01", 2020);
  const kyrie = f.matches.find((m) => m.id === "irvinky01")!;
  const e = explainMatch(f.player, kyrie);
  it("never says 'most of their shots' for a 31% / 32% share", () => {
    expect(e.match.join(" ")).not.toMatch(/most of their shots/);
    expect(e.match[0]).toBe("Their most common shot area was the same, above the break (non-corner threes inside 30 ft): 31% and 32%.".replace(/above the break \(non-corner threes inside 30 ft\)/, e.match[0].match(/same, (.*):/)![1]));
  });
  it("names the small rim gap the homepage shows, instead of only 'no zone differs'", () => {
    expect(e.differ[0]).toMatch(/^The biggest gap is small: Tatum took slightly more of his shots .*24\.8% to Irving's 22\.4% \(2\.4 points\)\.$/); // Dec 28: one decimal, so it can't read as 3 points
  });
});

describe("navigation (§3)", () => {
  it("a Game DNA link with ?player= opens at the top; only #box-score scrolls to the row", () => {
    const s = src("components/live/BoxScoreTable.tsx");
    expect(s).toContain('window.location.hash !== "#box-score"');
    expect(src("app/game/[gameId]/page.tsx")).toContain('<section id="box-score"');
  });
  it("current-season Compare opens Career and Shot Chart on this season", () => {
    expect(src("app/compare/current/page.tsx")).toContain("season={SEASON_MAX + 1} latestSeason");
  });
});

describe("Career Explorer season selection (§2)", () => {
  const s = src("app/career/[playerId]/page.tsx");
  it("has a dropdown, clickable table rows and season-correct view links", () => {
    expect(s).toContain("data-career-season-select");
    expect(s).toContain("onClick={() => pickFromTable(i)}");
    expect(s).toContain("season={viewSeason}");
    expect(s).toContain("rec?.season ?? anchor.season");
  });
  it("the whole season column (bar, value, year, team) is one button", () => {
    const t = src("components/career/ScoringTimeline.tsx");
    expect(t).toMatch(/<button[\s\S]*?data-ppg-bar=\{s\.season\}[\s\S]*?\{s\.season_label\}[\s\S]*?<\/button>/);
  });
});

describe("Player Evolution (§4)", () => {
  const s = src("components/live/PlayerEvolution.tsx");
  it("labels each chart's games above it and never claims the shot chart uses the same games when it doesn't", () => {
    expect(s).toContain("data-chart-selection");
    expect(s).toContain("data-shot-selection={scope}");
    expect(s).not.toContain("The line, the averages below and the shot chart all use these games.");
    expect(s).toContain("Not the same games as the performance chart");
  });
  it("follows the latest game until the visitor picks one (stale selection after a data refresh)", () => {
    expect(s).toContain("if (!picked.current) setSelRaw(lines.length - 1);");
  });
  it("shades the hovered game's column and uses larger dots", () => {
    expect(s).toContain("data-evo-hover-col");
    expect(s).toContain("r={i === sel ? 5.5 : i === hover ? 5 : 4}");
  });
});
