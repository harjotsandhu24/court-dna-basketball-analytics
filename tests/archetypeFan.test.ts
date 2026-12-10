import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { ARCHETYPE_LEAD, BAND_MIN, BELOW_PHRASE, PHRASE, archetypeLead, fanArchetype, fanContext, fanStat, type Band } from "@/lib/archetypeFan";
import { explainArchetype } from "@/lib/archetypeRules";
import { SEASON_MAX, SEASON_MIN, type TraitDimension } from "@/lib/config";
import type { CareerExplain, PlayerSeasonRecord } from "@/lib/types";

/**
 * Site-wide factual audit of the archetype explanations (owner, Phase 2, Dec 9). Every sentence the shared logic
 * generates, for all 11,635 stored player-seasons, is parsed against a whitelist of claim shapes and checked
 * independently against the season data. An unrecognised sentence, a comparison the data doesn't support, a rank
 * that doesn't match a recount of that season's eligible players, or a stat that differs from the stored record fails.
 * Origin: Giannis 2025-26's card said he "draws free throws far more often than the average eligible player", worded
 * from a standardized value rather than a measured stat.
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
const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

/** Rank recounted from the season file: highest first, ties share a rank. */
function recount(y: number, value: number, get: (r: PlayerSeasonRecord) => number | null | undefined) {
  const pool = SEASONS[y].filter(eligible).map(get).filter((v): v is number => v != null);
  return { rank: 1 + pool.filter((v) => v > value + 1e-9).length, of: pool.length, tied: pool.filter((v) => Math.abs(v - value) <= 1e-9).length > 1 };
}
const rankText = (x: { rank: number; of: number; tied: boolean }) => `${x.tied ? "tied for " : ""}${ord(x.rank)} of ${x.of} eligible players`;
const explainVal = (pid: string, y: number, k: "ftr" | "ts") => explainFor(pid)[String(y)]?.[k]?.[0];

/** Verify one stat line against the record; returns a list of problems. Every clause must be a known shape. */
function auditStat(r: PlayerSeasonRecord, dim: TraitDimension, stat: string): string[] {
  const y = r.season, b = r.basic, sd = (r.shot_dna ?? {}) as unknown as Record<string, number | undefined>;
  const bad: string[] = [];
  for (const clause of stat.split("; ")) {
    let m: RegExpMatchArray | null;
    if ((m = clause.match(/^(\d+\.\d) points per game, ((?:tied for )?\d+(?:st|nd|rd|th) of \d+ eligible players)(?:, in (\d+) minutes a night)?$/))) {
      const want = rankText(recount(y, b.pts!, (o) => o.basic.pts));
      if (dim !== "Scoring" || Number(m[1]) !== b.pts || !eligible(r)) bad.push(clause);
      else if (m[2] !== want) bad.push(`${clause} ≠ ${want}`);
      if (m[3] && Math.round(r.mp! / r.g!) !== Number(m[3])) bad.push(clause);
    } else if ((m = clause.match(/^(\d+\.\d) points per game in (\d+) games \(too few to rank\)$/))) {
      if (Number(m[1]) !== b.pts || Number(m[2]) !== r.g || eligible(r)) bad.push(clause);
    } else if ((m = clause.match(/^(\d+)% of his shots come within 3 feet of the rim$/))) {
      if (dim !== "Rim Pressure" || Math.round((sd.percent_fga_from_x0_3_range ?? -1) * 100) !== Number(m[1])) bad.push(clause);
    } else if ((m = clause.match(/^(\d+\.\d) free-throw attempts per 10 shots(?:, (.+))?$/))) {
      const v = explainVal(r.player_id, y, "ftr");
      if (dim !== "Rim Pressure" || v == null || (v * 10).toFixed(1) !== m[1]) bad.push(clause);
      else if ((m[2] ?? null) !== (eligible(r) ? rankText(recount(y, v, (o) => explainVal(o.player_id, y, "ftr"))) : null)) bad.push(`${clause}: rank`);
    } else if ((m = clause.match(/^(\d+\.\d)% true shooting \(counts threes and free throws\)(?:, (.+))?$/))) {
      const v = explainVal(r.player_id, y, "ts");
      if (dim !== "Efficiency" || v == null || (v * 100).toFixed(1) !== m[1]) bad.push(clause);
      else if ((m[2] ?? null) !== (eligible(r) ? rankText(recount(y, v, (o) => explainVal(o.player_id, y, "ts"))) : null)) bad.push(`${clause}: rank`);
    } else if ((m = clause.match(/^(\d+\.\d) assists per game$/))) {
      if (dim !== "Playmaking" || Number(m[1]) !== b.ast) bad.push(clause);
    } else if ((m = clause.match(/^(\d+\.\d) rebounds per game$/))) {
      if (dim !== "Rebounding" || Number(m[1]) !== b.trb) bad.push(clause);
    } else if ((m = clause.match(/^(\d+\.\d) steals and (\d+\.\d) blocks per game$/))) {
      if (dim !== "Defensive Activity" || Number(m[1]) !== b.stl || Number(m[2]) !== b.blk) bad.push(clause);
    } else if ((m = clause.match(/^(\d+)% of his shots are threes$/))) {
      if (dim !== "Perimeter Profile" || Math.round((sd.percent_fga_from_x3p_range ?? -1) * 100) !== Number(m[1])) bad.push(clause);
    } else bad.push(`unrecognised claim: ${clause}`);
  }
  return bad;
}

/** Which band (or below-line) a takeaway claims, from the shared phrase tables. */
function claimOf(dim: TraitDimension, takeaway: string): { band: Band } | { below: number } | null {
  for (const bnd of Object.keys(PHRASE[dim]) as Band[]) if (PHRASE[dim][bnd] === takeaway) return { band: bnd };
  for (const [at, p] of Object.entries(BELOW_PHRASE)) if (dim === "Scoring" && p === takeaway) return { below: Number(at) };
  return null;
}

const BANNED = /average|elite|\bbest\b|top \d+%|far more|percentile|threshold|z-score|\bhigher than\b/i;

describe("every stored player-season (11,635): no unsupported claim", () => {
  const problems: string[] = [];
  let seasons = 0, reasons = 0, stats = 0;
  for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
    for (const r of SEASONS[y]) {
      seasons++;
      const f = fan(r);
      const ex = explainArchetype(r.traits, r.pos_group, r.archetype);
      const tag = `${r.player} ${r.season_label} (${r.archetype})`;
      // lead: restates the rule the season met (or the balanced definition)
      const want = r.archetype.startsWith("Balanced") ? `An all-around ${r.pos_group.toLowerCase()}: no single part of his game fits a specialist role.`
        : ex.rule?.conds.length === 1 && r.archetype === "Interior Scorer" ? "A big man with a real scoring role." : ARCHETYPE_LEAD[r.archetype];
      if (f.lead !== want || !ex.reproduced) problems.push(`${tag}: lead/rule`);
      for (const x of f.reasons) {
        reasons++;
        const v = r.traits[x.dim] as number;
        const c = claimOf(x.dim, x.takeaway);
        if (!c) problems.push(`${tag}: unrecognised takeaway "${x.takeaway}"`);
        else if ("band" in c && !(v >= BAND_MIN[c.band] && (c.band === "top" || v < (c.band === "high" ? 90 : 75)))) problems.push(`${tag}: "${x.takeaway}" at ${v}`);
        else if ("below" in c && !(v < c.below)) problems.push(`${tag}: "${x.takeaway}" at ${v}`);
        if (BANNED.test(x.takeaway) || (x.stat && BANNED.test(x.stat))) problems.push(`${tag}: banned wording`);
        if (x.stat) { stats++; problems.push(...auditStat(r, x.dim, x.stat).map((p) => `${tag}: ${p}`)); }
      }
      if (BANNED.test(f.lead)) problems.push(`${tag}: banned wording in lead`);
    }
  }
  it("parses and verifies every sentence", () => {
    expect(seasons).toBe(11635);
    expect(reasons).toBeGreaterThan(15000);
    expect(stats).toBe(reasons); // every reason in the stored data has a measured stat
    expect(problems.slice(0, 20)).toEqual([]);
  });
});

describe("measured free-throw rate and true shooting are the pipeline's own values", () => {
  it("reproduce the stored standardized features for every season (winsorized at the 1st/99th percentile of eligible players)", () => {
    let n = 0;
    for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
      const q = SEASONS[y].filter((r) => r.qualified);
      for (const [k, vk] of [["ftr", "f_tr"], ["ts", "ts_percent"]] as const) {
        const a = q.map((r) => explainVal(r.player_id, y, k)!).sort((p, s) => p - s);
        const quant = (p: number) => { const i = (a.length - 1) * p, lo = Math.floor(i); return a[lo] + (a[Math.ceil(i)] - a[lo]) * (i - lo); };
        const lo = quant(0.01), hi = quant(0.99), c = a.map((v) => Math.min(Math.max(v, lo), hi));
        const mean = c.reduce((s, v) => s + v, 0) / c.length, sd = Math.sqrt(c.reduce((s, v) => s + (v - mean) ** 2, 0) / c.length);
        for (const r of SEASONS[y]) {
          const v = explainVal(r.player_id, y, k), z = r.vector[vk];
          if (v == null || z == null) continue;
          expect(Math.abs((Math.min(Math.max(v, lo), hi) - mean) / sd - z)).toBeLessThan(0.002);
          n++;
        }
      }
    }
    expect(n).toBe(23270);
  });
});

describe("Giannis 2025-26 (the reported card)", () => {
  const f = fan(find(2026, "Giannis"));
  it("states his measured free-throw rate and its rank instead of an inferred comparison", () => {
    const rim = f.reasons.find((r) => r.dim === "Rim Pressure")!;
    expect(rim.takeaway).toBe("Gets to the rim or the free-throw line as much as almost anyone");
    expect(rim.stat).toBe("61% of his shots come within 3 feet of the rim; 6.0 free-throw attempts per 10 shots, 5th of 377 eligible players");
  });
  it("scoring: his PPG and its rank, not a percentile", () => {
    expect(f.reasons.find((r) => r.dim === "Scoring")!.stat).toBe("27.6 points per game, 9th of 377 eligible players");
    expect(f.lead).toBe("A big man with a real scoring role who gets to the rim or the free-throw line a lot.");
  });
  it("percentiles stay in the details", () => {
    expect(f.details.map((d) => [d.label, Math.round(d.value)])).toEqual([["Attacking the Basket", 98], ["Scoring", 100]]);
  });
});

describe("guards, wings and bigs; edge cases", () => {
  it.each([
    [2016, "Stephen Curry", "Primary Creator"], [2026, "Gilgeous-Alexander", "Primary Creator"], [2026, "Anthony Edwards", "Two-Way Scorer"],
    [2026, "Mikal Bridges", "Connector"], [1998, "Kobe Bryant", "Balanced Wing"], [2016, "Tim Duncan", "Defensive Anchor"],
    [2026, "Rudy Gobert", "Defensive Anchor"], [2026, "Brook Lopez", "Stretch Big"], [2013, "LeBron James", "Interior Scorer"], [2026, "Joki", "Interior Scorer"],
  ])("%s %s → %s", (y, name, arch) => {
    const f = fan(find(y, name));
    expect(f.archetype).toBe(arch);
    expect(f.reasons.length).toBeGreaterThan(0);
  });
  it("every archetype appears in the audited data", () => {
    const seen = new Set(Object.values(SEASONS).flat().map((r) => r.archetype.startsWith("Balanced") ? "Balanced" : r.archetype));
    for (const a of [...Object.keys(ARCHETYPE_LEAD), "Balanced"]) expect(seen.has(a)).toBe(true);
  });
  it("Jokić 2025-26: a rim share of 22% is backed by his measured free-throw rate", () => {
    expect(fan(find(2026, "Joki")).reasons.find((r) => r.dim === "Rim Pressure")!.stat).toMatch(/^22% of his shots come within 3 feet of the rim; \d\.\d free-throw attempts per 10 shots, \d+(st|nd|rd|th) of 377 eligible players$/);
  });
  it("a low-minute season is never ranked (Sabonis 2025-26, 19 games)", () => {
    const s = fan(find(2026, "Sabonis"));
    expect(s.reasons.find((r) => r.dim === "Scoring")!.stat).toBe("15.8 points per game in 19 games (too few to rank)");
    expect(s.reasons.find((r) => r.dim === "Rim Pressure")!.stat).not.toMatch(/eligible/);
  });
  it("a big scoring role with a modest PPG rank names the minutes (Kobe 1997-98)", () => {
    expect(fan(find(1998, "Kobe Bryant")).reasons.find((r) => r.dim === "Scoring")!.stat).toBe("15.4 points per game, tied for 53rd of 309 eligible players, in 26 minutes a night");
  });
  it("ties say 'tied for'", () => {
    const tied = Object.values(SEASONS).flat().find((r) => eligible(r) && explainFor(r.player_id)[String(r.season)]?.pts?.[3]);
    expect(fanStat(tied!, "Scoring", explainFor(tied!.player_id)[String(tied!.season)])).toMatch(/tied for \d+/);
  });
  it("missing data: no numbers rather than estimates", () => {
    const g = find(2026, "Giannis");
    expect(fanArchetype(g, null).reasons.every((r) => r.stat === null)).toBe(true);
    const st = { ...explainFor(g.player_id)["2026"] };
    delete st.ftr;
    expect(fanStat(g, "Rim Pressure", st)).toBe("61% of his shots come within 3 feet of the rim");
  });
  it("Interior Scorer's second rule restates only that rule", () => {
    expect(archetypeLead("Interior Scorer", "Big", { Scoring: 60, Efficiency: 50, Playmaking: 50, Rebounding: 50, "Defensive Activity": 50, "Rim Pressure": 10, "Perimeter Profile": 10 })).toBe("A big man with a real scoring role.");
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
        for (const m of t.text.matchAll(/his ([a-z ]+?) (grew|shrank) enough/g)) expect(["grew", "shrank"]).toContain(m[2]);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(9000);
  });
});
