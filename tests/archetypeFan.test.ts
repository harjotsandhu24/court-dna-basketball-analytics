import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ARCHETYPE_LEAD, INTERIOR_SECOND_RULE, MEASURE, RATING_INPUTS, ROW_LABEL, archetypeLead, balancedLead, fanArchetype, fanContext, fanReason } from "@/lib/archetypeFan";
import { explainArchetype } from "@/lib/archetypeRules";
import { SEASON_MAX, SEASON_MIN, type TraitDimension } from "@/lib/config";
import type { CareerExplain, ExplainStatKey, PlayerSeasonRecord } from "@/lib/types";

/**
 * Site-wide audit of the archetype explanations (owner, Phase 2, Dec 10): every rationale must show the measured
 * inputs of the rating it explains, each with a rank among that season's eligible players that is recounted here
 * independently. Covers all 11,635 stored player-seasons and every archetype.
 *  - Inputs: each stored measure is re-standardized (winsorized at the 1st/99th percentile of eligible players) and must
 *    reproduce the pipeline's stored feature vector, proving it is the number the rating was built from.
 *  - Ranks: recounted from every eligible player's value; ties share a rank and say "tied"; never for ineligible players.
 *  - Metric integrity: a row may list only its own rating's inputs; box-score numbers only as "Per game:" context.
 *  - Wording: no intensity claims ("a lot", "almost anyone", "one of the", "elite", "best"…) in the card text.
 */
const read = <T,>(p: string) => JSON.parse(readFileSync(p, "utf8")) as T;
const SEASONS: Record<number, PlayerSeasonRecord[]> = {};
for (let y = SEASON_MIN; y <= SEASON_MAX; y++) SEASONS[y] = read(`public/data/seasons/${y}.json`);
const EXPLAIN = new Map<string, CareerExplain>();
const explainFor = (pid: string) => {
  if (!EXPLAIN.has(pid)) EXPLAIN.set(pid, read(`public/data/career_explain/${pid}.json`));
  return EXPLAIN.get(pid)!;
};
const eligible = (r: PlayerSeasonRecord) => (r.mp ?? 0) >= 500 && (r.g ?? 0) >= 20;
const find = (y: number, name: string) => SEASONS[y].find((r) => r.player.includes(name))!;
const fan = (r: PlayerSeasonRecord) => fanArchetype(r, explainFor(r.player_id));
const val = (pid: string, y: number, k: ExplainStatKey) => explainFor(pid)[String(y)]?.[k]?.[0];
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

const VECTOR: Record<string, string> = {
  pts100: "pts_per_100_poss", usg: "usg_percent", ts: "ts_percent", ast_pct: "ast_percent", tov_pct: "tov_percent", trb_pct: "trb_percent",
  stl_pct: "stl_percent", blk_pct: "blk_percent", ftr: "f_tr", rim: "percent_fga_from_x0_3_range", three: "percent_fga_from_x3p_range", dist: "avg_dist_fga",
};

/** Independent rank text for a measure: recount over the season's eligible players. */
const POOLS = new Map<string, number[]>();
function expectedRank(y: number, k: ExplainStatKey, v: number): string {
  const key = `${y}:${k}`;
  if (!POOLS.has(key)) POOLS.set(key, SEASONS[y].filter(eligible).map((o) => val(o.player_id, y, k)).filter((x): x is number => x != null));
  const pool = POOLS.get(key)!;
  const rank = 1 + pool.filter((x) => x > v + 1e-9).length;
  const tied = pool.filter((x) => Math.abs(x - v) <= 1e-9).length > 1;
  return `${tied ? "tied " : ""}${ord(rank)} of ${pool.length}`;
}

const BANNED = /\ba lot\b|almost anyone|one of the|\belite\b|\bbest\b|\bbiggest\b|constantly|top \d+%|far more|average eligible|percentile|threshold/i;

describe("every stored player-season (11,635): measured inputs, verified ranks, no unsupported wording", () => {
  const problems: string[] = [];
  let seasons = 0, rows = 0, measures = 0, ranked = 0;
  for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
    for (const r of SEASONS[y]) {
      seasons++;
      const f = fan(r);
      const ex = explainArchetype(r.traits, r.pos_group, r.archetype);
      const tag = `${r.player} ${r.season_label} (${r.archetype})`;
      const wantLead = r.archetype.startsWith("Balanced") ? balancedLead(r.pos_group)
        : ex.rule?.conds.length === 1 && r.archetype === "Interior Scorer" ? INTERIOR_SECOND_RULE : ARCHETYPE_LEAD[r.archetype];
      if (!ex.reproduced || f.lead !== wantLead) problems.push(`${tag}: lead/rule`);
      // rows = the rule's conditions (or, for a balanced season, his two highest ratings at the 55th or higher)
      const wantDims = ex.rule ? ex.rule.conds.map((c) => c.dim)
        : (Object.keys(ROW_LABEL) as TraitDimension[]).filter((d) => (r.traits[d] ?? -1) >= 55).sort((a, b) => (r.traits[b] as number) - (r.traits[a] as number)).slice(0, 2);
      if (JSON.stringify(f.reasons.map((x) => x.dim)) !== JSON.stringify(wantDims)) problems.push(`${tag}: rows`);
      const text = [f.lead, f.rankNote ?? ""];
      for (const row of f.reasons) {
        rows++;
        if (row.label !== ROW_LABEL[row.dim]) problems.push(`${tag}: label`);
        if (row.measures.map((m) => m.key).join() !== RATING_INPUTS[row.dim].join()) problems.push(`${tag}: ${row.dim} inputs ${row.measures.map((m) => m.key)}`);
        for (const m of row.measures) {
          measures++;
          const v = val(r.player_id, y, m.key)!;
          if (m.value !== MEASURE[m.key]!.fmt(v)) problems.push(`${tag}: ${m.key} value`);
          if (eligible(r)) {
            ranked++;
            if (m.rank !== expectedRank(y, m.key, v)) problems.push(`${tag}: ${m.key} rank ${m.rank} ≠ ${expectedRank(y, m.key, v)}`);
          } else if (m.rank !== null) problems.push(`${tag}: ranked although ineligible`);
          text.push(m.name, m.value, m.rank ?? "");
        }
        if (row.context && !/^Per game: /.test(row.context)) problems.push(`${tag}: unlabelled context`);
        if (row.context) {
          const nums = row.context.match(/\d+\.\d/g) ?? [];
          const box = { Scoring: [r.basic.pts], Playmaking: [r.basic.ast], Rebounding: [r.basic.trb], "Defensive Activity": [r.basic.stl, r.basic.blk] }[row.dim as string] ?? [];
          if (nums.map(Number).join() !== box.join()) problems.push(`${tag}: context ${row.context}`);
        }
        text.push(row.label, row.context ?? "");
      }
      if (f.rankNote && eligible(r) !== f.rankNote.startsWith("Ranks are among")) problems.push(`${tag}: rank note`);
      if (BANNED.test(text.join(" | "))) problems.push(`${tag}: banned wording: ${text.join(" | ").match(BANNED)![0]}`);
    }
  }
  it("checks every row, measure and rank", () => {
    expect(seasons).toBe(11635);
    expect(rows).toBeGreaterThan(20000);
    expect(measures).toBeGreaterThan(35000);
    expect(ranked).toBeGreaterThan(30000);
    expect(problems.slice(0, 20)).toEqual([]);
  });
});

describe("the measures are the ratings' own inputs", () => {
  it("each of the 12 inputs reproduces the stored standardized feature for every player-season", () => {
    let n = 0;
    for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
      const q = SEASONS[y].filter((r) => r.qualified);
      for (const [k, vk] of Object.entries(VECTOR) as [ExplainStatKey, string][]) {
        const a = q.map((r) => val(r.player_id, y, k)!).sort((p, s) => p - s);
        const quant = (p: number) => { const i = (a.length - 1) * p, lo = Math.floor(i); return a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo); };
        const lo = quant(0.01), hi = quant(0.99), c = a.map((v) => Math.min(Math.max(v, lo), hi));
        const mean = c.reduce((s, v) => s + v, 0) / c.length, sd = Math.sqrt(c.reduce((s, v) => s + (v - mean) ** 2, 0) / c.length);
        for (const r of SEASONS[y]) {
          const v = val(r.player_id, y, k), z = r.vector[vk];
          expect(v).not.toBeUndefined();
          if (z == null) continue;
          expect(Math.abs((Math.min(Math.max(v!, lo), hi) - mean) / sd - z)).toBeLessThan(0.002);
          n++;
        }
      }
    }
    expect(n).toBe(139620);
  });
  it("every rating's inputs are its features in the pipeline (lib/config.ts)", () => {
    expect(RATING_INPUTS.Scoring.map((k) => VECTOR[k])).toEqual(["usg_percent", "pts_per_100_poss"]);
    expect(RATING_INPUTS["Rim Pressure"].map((k) => VECTOR[k])).toEqual(["percent_fga_from_x0_3_range", "f_tr"]);
    expect(RATING_INPUTS["Perimeter Profile"].map((k) => VECTOR[k])).toEqual(["percent_fga_from_x3p_range", "avg_dist_fga"]);
    expect(RATING_INPUTS["Defensive Activity"].map((k) => VECTOR[k])).toEqual(["stl_percent", "blk_percent"]);
    expect(RATING_INPUTS.Rebounding.map((k) => VECTOR[k])).toEqual(["trb_percent"]);
    expect(RATING_INPUTS.Efficiency.map((k) => VECTOR[k])).toEqual(["ts_percent"]);
    expect(RATING_INPUTS.Playmaking.map((k) => VECTOR[k])).toEqual(["ast_percent"]);
  });
});

describe("reported cards (owner's iPhone screenshots)", () => {
  const row = (r: PlayerSeasonRecord, d: TraitDimension) => fan(r).reasons.find((x) => x.dim === d)!;
  const line = (r: PlayerSeasonRecord, d: TraitDimension) => row(r, d).measures.map((m) => `${m.name} ${m.value} · ${m.rank}`);
  it("Giannis 2025-26: scoring role is usage and points per 100, not PPG; rim share and free-throw rate separately", () => {
    const g = find(2026, "Giannis");
    for (const l of [...line(g, "Scoring"), ...line(g, "Rim Pressure")]) expect(l).toMatch(/ · (tied )?\d+(st|nd|rd|th) of 377$/);
    expect(row(g, "Scoring").measures.map((m) => m.name)).toEqual(["Usage rate", "Points per 100 possessions"]);
    expect(row(g, "Rim Pressure").measures.map((m) => `${m.name} ${m.value} · ${m.rank}`)).toEqual(["Shots within 3 feet 61% · 20th of 377", "Free-throw attempts per 10 shots 6.0 · 5th of 377"]);
    expect(row(g, "Scoring").context).toBe("Per game: 27.6 points in 29 minutes");
  });
  it("Gobert 2025-26: steal and block rates and rebound rate are ranked; per-game numbers are context only", () => {
    const g = find(2026, "Rudy Gobert");
    expect(row(g, "Defensive Activity").measures.map((m) => m.key)).toEqual(["stl_pct", "blk_pct"]);
    expect(row(g, "Rebounding").measures.map((m) => m.name)).toEqual(["Rebound rate"]);
    expect(row(g, "Rebounding").context).toBe("Per game: 11.5 rebounds");
  });
  it("a Primary Creator's playmaking is ranked on assist rate", () => {
    const c = find(2026, "Gilgeous-Alexander");
    expect(c.archetype).toBe("Primary Creator");
    expect(row(c, "Playmaking").measures[0].name).toBe("Assist rate");
  });
});

describe("guards, wings, bigs and edge cases", () => {
  it.each([
    [2016, "Stephen Curry", "Primary Creator"], [2026, "Anthony Edwards", "Two-Way Scorer"], [2026, "Mikal Bridges", "Connector"],
    [1998, "Kobe Bryant", "Balanced Wing"], [2016, "Tim Duncan", "Defensive Anchor"], [2026, "Brook Lopez", "Stretch Big"],
    [2013, "LeBron James", "Interior Scorer"], [2026, "Joki", "Interior Scorer"],
  ])("%s %s → %s", (y, name, arch) => {
    const f = fan(find(y, name));
    expect(f.archetype).toBe(arch);
    expect(f.reasons.length).toBeGreaterThan(0);
    expect(f.reasons.every((r) => r.measures.length > 0)).toBe(true);
  });
  it("every archetype appears in the audited data", () => {
    const seen = new Set(Object.values(SEASONS).flat().map((r) => (r.archetype.startsWith("Balanced") ? "Balanced" : r.archetype)));
    for (const a of [...Object.keys(ARCHETYPE_LEAD), "Balanced"]) expect(seen.has(a)).toBe(true);
  });
  it("box score and advanced measures can disagree; the card ranks the advanced one (Duncan 2015-16: modest per-game blocks, high block rate)", () => {
    const d = find(2016, "Tim Duncan");
    const def = fan(d).reasons.find((x) => x.dim === "Defensive Activity")!;
    expect(def.context).toBe("Per game: 0.8 steals, 1.3 blocks");
    const blk = def.measures.find((m) => m.key === "blk_pct")!;
    expect(Number(blk.rank!.match(/(\d+)/)![1])).toBeLessThan(60);
  });
  it("a low-minute season is shown unranked with the reason (Sabonis 2025-26, 19 games)", () => {
    const s = fan(find(2026, "Sabonis"));
    expect(s.rankNote).toBe("Not ranked: he played 19 games and 564 minutes in 2025-26, under the 500 minutes and 20 games needed.");
    expect(s.reasons.flatMap((r) => r.measures).every((m) => m.rank === null)).toBe(true);
  });
  it("ties say 'tied'", () => {
    const hit = Object.values(SEASONS).flat().find((r) => eligible(r) && explainFor(r.player_id)[String(r.season)]?.usg?.[3]);
    expect(fanReason(hit!, "Scoring", explainFor(hit!.player_id)[String(hit!.season)]).measures[0].rank).toMatch(/^tied \d+/);
  });
  it("missing data: no numbers rather than estimates", () => {
    const g = find(2026, "Giannis");
    const none = fanArchetype(g, null);
    expect(none.rankNote).toBeNull();
    expect(none.reasons.every((r) => r.measures.length === 0 && r.context === null)).toBe(true);
    const st = { ...explainFor(g.player_id)["2026"] };
    delete st.ftr;
    expect(fanReason(g, "Rim Pressure", st).measures.map((m) => m.key)).toEqual(["rim"]);
  });
  it("Interior Scorer's second rule restates only that rule", () => {
    expect(archetypeLead("Interior Scorer", "Big", { Scoring: 60, Efficiency: 50, Playmaking: 50, Rebounding: 50, "Defensive Activity": 50, "Rim Pressure": 10, "Perimeter Profile": 10 })).toBe(INTERIOR_SECOND_RULE);
  });
});

describe("season-to-season context", () => {
  it("every role change names the previous season, and position changes are real", () => {
    let checked = 0;
    const byPlayer = new Map<string, PlayerSeasonRecord[]>();
    for (const r of Object.values(SEASONS).flat()) byPlayer.set(r.player_id, [...(byPlayer.get(r.player_id) ?? []), r]);
    for (const recs of byPlayer.values()) {
      recs.sort((a, b) => a.season - b.season);
      for (let i = 1; i < recs.length; i++) {
        const [p, c] = [recs[i - 1], recs[i]];
        const t = fanContext(p, c)!;
        expect(t.same).toBe(p.archetype === c.archetype);
        expect(t.text).toContain(p.season_label);
        if (/listed as a/.test(t.text)) expect(p.pos_group).not.toBe(c.pos_group);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(9000);
  });
});
