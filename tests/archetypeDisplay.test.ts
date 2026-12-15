import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { ARCHETYPE_RULES, displayArchetype, explainArchetype, SCORING_BIG } from "@/lib/archetypeRules";
import { ARCHETYPE_LEAD, archetypeLead } from "@/lib/archetypeFan";
import scoringBig from "@/lib/scoringBigSeasons.json";
import type { PlayerSeasonRecord } from "@/lib/types";

/** Independent audit, Dec 14: the scoring-based Big fallback is shown as "Scoring Big"; the rim-pressure-backed rule
 *  keeps "Interior Scorer". Display only: stored labels, rules, thresholds and data are unchanged. */
const ALL: PlayerSeasonRecord[] = fs.readdirSync("public/data/seasons").sort().flatMap((f) => JSON.parse(fs.readFileSync(`public/data/seasons/${f}`, "utf8")));
const find = (name: string, season: number) => ALL.find((r) => r.player === name && r.season === season)!;
const FALLBACK = ARCHETYPE_RULES[ARCHETYPE_RULES.length - 1];

describe("Interior Scorer vs Scoring Big (display only)", () => {
  it("the rules still reproduce every stored label, and stored labels are untouched", () => {
    expect(ALL.length).toBe(11635);
    expect(ALL.filter((r) => !explainArchetype(r.traits, r.pos_group, r.archetype).reproduced)).toEqual([]);
    expect(ALL.filter((r) => r.archetype === "Scoring Big")).toEqual([]); // never stored, only shown
    expect(FALLBACK).toMatchObject({ archetype: "Interior Scorer", display: SCORING_BIG, conds: [{ dim: "Scoring", op: ">=", at: 55 }] });
  });
  it("the derived list is exactly the seasons the fallback assigns (fails if data or rules change without regenerating it)", () => {
    const replay = ALL.filter((r) => r.archetype === "Interior Scorer" && explainArchetype(r.traits, r.pos_group, r.archetype).rule === FALLBACK).map((r) => `${r.player_id}_${r.season}`);
    expect([...scoringBig.keys].sort()).toEqual(replay.sort());
    expect(replay.length).toBe(646);
    expect(ALL.filter((r) => replay.includes(`${r.player_id}_${r.season}`) && !r.small_sample).length).toBe(602);
  });
  it("named seasons get the right name, with or without their percentiles (map and similarity pool have none)", () => {
    const cases: [string, number, string][] = [
      ["Tobias Harris", 2026, SCORING_BIG], ["Bobby Portis", 2026, SCORING_BIG], ["Naz Reid", 2026, SCORING_BIG], ["Nikola Vučević", 2026, SCORING_BIG],
      ["Tobias Harris", 2016, SCORING_BIG], // Rim Pressure 70th: close, but under the 75th line
      ["Naz Reid", 2021, "Interior Scorer"], ["Rudy Gobert", 2019, "Interior Scorer"], ["Shaquille O'Neal", 2000, "Interior Scorer"], ["Joel Embiid", 2017, "Interior Scorer"],
      ["Rudy Gobert", 2026, "Defensive Anchor"], // other roles unchanged
    ];
    for (const [name, season, want] of cases) {
      const r = find(name, season);
      expect(displayArchetype(r), `${name} ${season}`).toBe(want);
      expect(displayArchetype({ player_id: r.player_id, season: r.season, archetype: r.archetype }), `${name} ${season} (no percentiles)`).toBe(want);
    }
  });
  it("every season agrees between the replay path and the list path", () => {
    const off = ALL.filter((r) => displayArchetype(r) !== displayArchetype({ player_id: r.player_id, season: r.season, archetype: r.archetype }));
    expect(off.map((r) => `${r.player} ${r.season}`)).toEqual([]);
  });
  it("the explanation describes the rule actually applied", () => {
    const r = find("Tobias Harris", 2026);
    const ex = explainArchetype(r.traits, r.pos_group, r.archetype);
    expect(ex.display).toBe(SCORING_BIG);
    expect(ex.plain).toMatch(/scoring role/);
    expect(ex.plain).toMatch(/doesn.t reach the Interior Scorer.s rim-pressure line/);
    expect(ex.nearMisses.map((m) => m.archetype)).toContain("Interior Scorer");
    expect(archetypeLead(r, null, null)).toBe(ARCHETYPE_LEAD[SCORING_BIG]);
    const strict = find("Shaquille O'Neal", 2000);
    expect(explainArchetype(strict.traits, strict.pos_group, strict.archetype).display).toBe("Interior Scorer");
    expect(archetypeLead(strict, null, null)).toBe(ARCHETYPE_LEAD["Interior Scorer"]);
  });
});
