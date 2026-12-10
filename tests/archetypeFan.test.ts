import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fanArchetype, fanContext, archetypeLead, ppgRank } from "@/lib/archetypeFan";
import { SEASON_MAX, SEASON_MIN } from "@/lib/config";
import type { PlayerSeasonRecord, SeasonBenchmarks } from "@/lib/types";

/**
 * Fan-first archetype explanations (owner, Phase 2 final review, Dec 9): the takeaway in basketball words, real stats
 * second, exact percentiles only in "How this was decided". Regression for the Giannis 2025-26 card, which showed
 * "Scoring 100th (rule: 55th or higher) · 27.6 PPG" — correct, but read as "best scorer" when his PPG was 9th.
 */
const read = <T,>(p: string) => JSON.parse(readFileSync(p, "utf8")) as T;
const bm = read<SeasonBenchmarks>("public/data/season_benchmarks.json");
const season = (y: number) => read<PlayerSeasonRecord[]>(`public/data/seasons/${y}.json`);
const find = (y: number, name: string) => season(y).find((r) => r.player.includes(name))!;
const mainText = (y: number, name: string) => {
  const f = fanArchetype(find(y, name), bm);
  return [f.lead, ...f.reasons.flatMap((r) => [r.takeaway, r.stat ?? ""])].join(" | ");
};

describe("Giannis 2025-26 (the reported card)", () => {
  const g = find(2026, "Giannis");
  const f = fanArchetype(g, bm);
  it("keeps the stored classification", () => {
    expect(f.archetype).toBe("Interior Scorer");
    expect(f.explanation.reproduced).toBe(true);
  });
  it("leads with a plain basketball description", () => {
    expect(f.lead).toBe("A big man who does his scoring close to the basket and at the free-throw line.");
  });
  it("gives his real PPG with its rank among the same eligible players, not a percentile", () => {
    const s = f.reasons.find((r) => r.dim === "Scoring")!;
    expect(s.stat).toBe("27.6 points per game, 9th of 377 eligible players");
    expect(s.takeaway).not.toMatch(/best|top scorer|highest/i);
  });
  it("states the real rim share", () => {
    expect(f.reasons.find((r) => r.dim === "Rim Pressure")!.stat).toMatch(/^61% of his shots come within 3 feet of the rim/);
  });
  it("keeps percentiles and rules out of the main text and in the details", () => {
    expect(mainText(2026, "Giannis")).not.toMatch(/percentile|\d+(st|nd|rd|th) \(|rule|threshold|100th/i);
    expect(f.details.map((d) => [d.label, Math.round(d.value), d.need])).toEqual([
      ["Attacking the Basket", 98, "75th or higher"],
      ["Scoring", 100, "55th or higher"],
    ]);
  });
});

describe("PPG rank", () => {
  it("matches the eligible-player list in the season file", () => {
    for (const y of [1998, 2013, 2016, 2026]) {
      const elig = season(y).filter((r) => (r.mp ?? 0) >= 500 && (r.g ?? 0) >= 20 && r.basic.pts != null);
      expect(bm[String(y)].ppg_desc!.length).toBe(elig.length);
      for (const r of elig) expect(ppgRank(r, bm)!.rank).toBe(1 + elig.filter((o) => o.basic.pts! > r.basic.pts!).length);
    }
  });
  it("isn't given to a player outside the eligible group", () => {
    const sab = find(2026, "Sabonis");
    expect(ppgRank(sab, bm)).toBeNull();
    expect(fanArchetype(sab, bm).reasons.find((r) => r.dim === "Scoring")!.stat).toBe("15.8 points per game in 19 games (too few games to rank)");
  });
  it("explains a high scoring role with a modest PPG by minutes (Kobe 1997-98)", () => {
    expect(fanArchetype(find(1998, "Kobe Bryant"), bm).reasons.find((r) => r.dim === "Scoring")!.stat).toBe("15.4 points per game, 53rd of 309 eligible players, in 26 minutes a night");
  });
});

describe("guards, wings and bigs", () => {
  it.each([
    [2016, "Stephen Curry", "Primary Creator", /offense runs through him/],
    [2026, "Gilgeous-Alexander", "Primary Creator", /offense runs through him/],
    [2026, "Anthony Edwards", "Two-Way Scorer", /scorer who also makes plays on defense/],
    [2026, "Mikal Bridges", "Connector", /glue/],
    [1998, "Kobe Bryant", "Balanced Wing", /all-around wing/],
    [2016, "Tim Duncan", "Defensive Anchor", /defense and rebounding, not scoring/],
    [2026, "Rudy Gobert", "Defensive Anchor", /defense and rebounding/],
    [2026, "Brook Lopez", "Stretch Big", /shooting threes/],
    [2013, "LeBron James", "Interior Scorer", /close to the basket/],
  ])("%s %s → %s", (y, name, arch, lead) => {
    const f = fanArchetype(find(y, name), bm);
    expect(f.archetype).toBe(arch);
    expect(f.lead).toMatch(lead);
    expect(f.reasons.length).toBeGreaterThan(0);
  });
  it("says 'doesn't need many shots' for a below-the-middle scoring condition (Duncan 2015-16)", () => {
    expect(fanArchetype(find(2016, "Tim Duncan"), bm).reasons.find((r) => r.dim === "Scoring")!.takeaway).toBe("Doesn’t need many shots");
  });
  it("gives a balanced season its closest specialist role", () => {
    expect(fanArchetype(find(1998, "Kobe Bryant"), bm).balanced!.closest).toBe("Primary Creator");
  });
});

describe("every stored season", () => {
  it("only uses 'one of the league’s…' words at the 90th percentile or above, and the main text has no percentiles", () => {
    let n = 0;
    for (let y = SEASON_MIN; y <= SEASON_MAX; y++) {
      for (const r of season(y)) {
        const f = fanArchetype(r, bm);
        expect(f.lead.length).toBeGreaterThan(10);
        for (const x of f.reasons) {
          const v = r.traits[x.dim] as number;
          if (/league’s|constantly|Lives beyond/.test(x.takeaway)) expect(v).toBeGreaterThanOrEqual(90);
          expect(`${x.takeaway} ${x.stat ?? ""}`).not.toMatch(/percentile|threshold/);
        }
        n++;
      }
    }
    expect(n).toBe(11635);
  });
});

describe("season-to-season context", () => {
  it("explains a role change from a position change in plain words (LeBron 2011-12 → 2012-13)", () => {
    const prev = find(2012, "LeBron James"), cur = find(2013, "LeBron James");
    const c = fanContext(prev, cur)!;
    if (prev.archetype === cur.archetype) expect(c.same).toBe(true);
    else expect(c.text).toMatch(prev.pos_group !== cur.pos_group ? /listed as a big this season/ : /New role/);
  });
  it("Interior Scorer's second rule (any big with a real scoring role) reads differently", () => {
    expect(archetypeLead("Interior Scorer", "Big", { Scoring: 60, Efficiency: 50, Playmaking: 50, Rebounding: 50, "Defensive Activity": 50, "Rim Pressure": 10, "Perimeter Profile": 10 })).toBe("A big man with a real scoring role.");
  });
});
