/**
 * Game DNA gsr-8 (owner-approved Dec 30, 2026): soft compression beyond 2.5 SD, each game on its own season's scale,
 * refit noise and percentiles, and "Why this match?". Regression tests for the audit's named cases.
 */
import { describe, expect, it } from "vitest";
import fx from "./fixtures/gsr8-games.json";
import poolJson from "../lib/gameMatch/pool.json";
import { candidatesFrom, contributions, gameProfile, GAME_FEATURES, GAME_MATCH_MODEL_VERSION, MAX_DISTANCE, poolExtremes, seasonScales, soften, styleResemblance, whyThisMatch, type Pool } from "../lib/gameMatch/model";
import { computeMatchView, type MatchCard } from "../lib/gameMatch/live";
import { FAIR_MIN, QUALITY_MIN, matchStrength } from "../lib/gameMatch/strength";
import { percentileMeaning, whyCautions } from "../components/live/WhyThisMatch";

const pool = poolJson as unknown as Pool;
const G = fx as unknown as Record<string, { name: string; gameId: string; brId: string; season: number; input: Parameters<typeof gameProfile>[0] }>;
const view = (k: string) => {
  const g = G[k];
  const v = computeMatchView(g.input, g.gameId, "x", g.brId, g.name.split(" ").slice(-1)[0], g.season);
  if (v.status !== "ok" && v.status !== "nearest") throw new Error(v.status);
  return v;
};
const disjoint = (m: MatchCard) => {
  const a = [...m.why.tendencies, ...m.why.close, ...m.why.differences].map((r) => r.feature);
  expect(new Set(a).size).toBe(a.length);
};

describe("gsr-8 model", () => {
  it("is the version the caches key on", () => expect(GAME_MATCH_MODEL_VERSION).toBe("gsr-8"));
  it("standardizes every season on its own unclipped scale, then compresses beyond 2.5 SD", () => {
    const cands = candidatesFrom(pool);
    const sc = seasonScales(pool);
    for (const c of cands.filter((_, i) => i % 997 === 0)) {
      const s = sc.get(c.season)!;
      c.z.forEach((z, k) => expect(z).toBeCloseTo(soften((c.raw[k] - s.mean[k]) / s.sd[k]), 12));
    }
    expect(soften(2)).toBe(2);
    expect(soften(4)).toBeCloseTo(2.5 + Math.log(2.5), 12);
    expect(soften(-4)).toBeCloseTo(-(2.5 + Math.log(2.5)), 12);
    // monotone: a more extreme value is still more extreme
    expect(soften(12)).toBeGreaterThan(soften(6));
  });
  it("measures a game against its own season (a 1997 game is not judged by 2025-26 norms)", () => {
    const g = G.kobe81.input;
    const own = gameProfile(g, pool, undefined, 2006), late = gameProfile(g, pool, undefined, 2026);
    if (!own.eligible || !late.eligible) throw new Error();
    expect(own.season).toBe(2006);
    expect(own.zUnbounded[4]).not.toBeCloseTo(late.zUnbounded[4], 3); // three-point share means less in 2026
    expect(gameProfile(g, pool, undefined, 2027).eligible && (gameProfile(g, pool, undefined, 2027) as typeof own).season).toBe(2026);
  });
  it("the 'fair' floor is the quality bound on the percentile scale", () => {
    expect(styleResemblance(MAX_DISTANCE)).toBe(QUALITY_MIN);
    expect(matchStrength(QUALITY_MIN)).toBe("loosely");
    expect(matchStrength(QUALITY_MIN - 1)).toBe("loose");
    // owner, Dec 30: fair 75-84 and loosely similar 52-74, tested and kept (results/gsr8.json bands)
    expect(FAIR_MIN).toBe(75);
    expect([95, 85, 84, 75, 74, 52].map(matchStrength)).toEqual(["very-close", "close", "fair", "fair", "loosely", "loosely"]);
  });
});

describe("audit cases", () => {
  it("Luka Dončić 60/21/10 (Dec 27, 2022): Giannis 2019-20, 83rd; scoring and usage beyond any season", () => {
    const v = view("luka60");
    const m = v.matches[0];
    expect(`${m.name} ${m.seasonLabel}`).toBe("Giannis Antetokounmpo 2019-20");
    expect(m.resemblance).toBe(83);
    expect(m.why.beyond).toEqual(["pts_per_100_poss", "usg_percent"]);
    expect(whyCautions(m, false).join(" ")).toMatch(/^Scoring rate and usage rate in this game are beyond any qualified season since 1996-97/);
    expect(m.next).toMatchObject({ name: "Joel Embiid", seasonLabel: "2023-24", nearTie: false });
    disjoint(m);
  });
  it("Kobe Bryant 81: no season is close on scoring or usage, and the card says so", () => {
    const v = view("kobe81");
    const m = v.matches[0];
    expect(m.why.beyond).toEqual(["pts_per_100_poss", "usg_percent"]);
    expect(m.resemblance!).toBeLessThan(85); // never "close" or "very close"
    const diffs = m.why.differences.map((r) => r.feature);
    expect(diffs).toContain("usg_percent");
    expect(diffs).toContain("pts_per_100_poss");
    expect(whyCautions(m, v.status === "nearest").length).toBeGreaterThan(0);
  });
  it("near-ties are named as about equally close; a clear runner-up is called clearly farther", () => {
    const tied = (["sengun", "kobe81", "luka60"] as const).map((k) => view(k).matches[0]).find((m) => m.next?.nearTie);
    expect(tied).toBeDefined();
    expect(percentileMeaning(tied!)[2]).toMatch(/nearly as close: the gap is within what one game can measure/);
    const luka = view("luka60").matches[0];
    expect(percentileMeaning(luka)[2]).toMatch(/^The next closest, Joel Embiid\u2019s 2023-24 \(66th\), is clearly farther\.$/);
  });
  // Owner, Dec 30: other seasons are highlighted only when genuinely tied with the closest one (0.25 SE).
  it("shows alternative seasons only when they are genuine near-ties", () => {
    for (const k of Object.keys(G)) {
      const v = view(k);
      v.matches.slice(1).forEach((m) => expect(v.matches[0].next?.nearTie || m.rank > 1).toBe(true));
      if (v.matches.length > 1) expect(v.matches[0].next?.nearTie).toBe(true);
      else expect(v.matches[0].next?.nearTie ?? false).toBe(false);
    }
    expect(view("luka60").matches).toHaveLength(1);
  });
  it("an ordinary game (Şengün 20/6/6) gets ordinary wording and no cautions", () => {
    const m = view("sengun").matches[0];
    expect(m.why.beyond).toEqual([]);
    expect(whyCautions(m, false)).toEqual([]);
    expect(m.resemblance!).toBeGreaterThanOrEqual(85);
  });
});

describe("Why this match? rules", () => {
  const cands = candidatesFrom(pool);
  const ext = poolExtremes(cands);
  it("a season with nothing in common says so instead of inventing similarities", () => {
    const p = gameProfile(G.sengun.input, pool, undefined, 2026);
    if (!p.eligible) throw new Error();
    const far = { ...cands[0], z: cands[0].z.map((z, k) => z + (p.z[k] > 0 ? -6 : 6)), raw: cands[0].raw.map((r) => r * 3) };
    const w = whyThisMatch(p, far, ext, { game: "A", season: "B" });
    expect(w.tendencies).toEqual([]);
    expect(w.close).toEqual([]);
    expect(w.alike).toBe("No single measure lines up closely; this is the nearest season overall.");
  });
  it("one measure, one list; shares add up to the distance; the summary names only selected rows", () => {
    for (const k of Object.keys(G)) {
      for (const m of view(k).matches) {
        disjoint(m);
        expect(m.why.all.reduce((a, r) => a + r.share, 0)).toBeCloseTo(1, 9);
        const named = m.why.summary.toLowerCase();
        for (const r of m.why.all) {
          const inSummary = named.includes(r.label.toLowerCase());
          const selected = m.why.differences.slice(0, 2).some((x) => x.feature === r.feature) || m.why.close.slice(0, 2).some((x) => x.feature === r.feature);
          if (inSummary) expect(selected).toBe(true);
        }
        // tendencies are 1+ SD on the same side for both, and carry under 12% of the distance
        for (const t of m.why.tendencies) expect(t.share).toBeLessThan(0.12);
        for (const d of m.why.differences) expect(d.share).toBeGreaterThanOrEqual(0.1);
      }
    }
  });
  it("shares come from the same terms as the distance", () => {
    const p = gameProfile(G.luka60.input, pool, undefined, 2023);
    if (!p.eligible) throw new Error();
    const c = cands.find((x) => x.playerId === "antetgi01" && x.season === 2020)!;
    const terms = contributions(p, c);
    const w = whyThisMatch(p, c, ext, { game: "A", season: "B" });
    const D = terms.reduce((a, b) => a + b, 0);
    GAME_FEATURES.forEach((f, k) => expect(w.all[k].share).toBeCloseTo(terms[k] / D, 12));
  });
});

// Owner, Dec 30 final review: equal displayed percentiles are explained (ranked by exact distance, percentile rounded).
import { REFERENCE_LABEL, sameRoundedNote, closenessSentence as cs } from "../lib/gameMatch/strength";
describe("equal percentiles and the named reference", () => {
  it("explains two seasons showing the same percentile, and says nothing otherwise", () => {
    const a = { name: "JJ Redick", resemblance: 97 }, b = { name: "Allan Houston", resemblance: 97 }, c = { name: "Bradley Beal", resemblance: 95 };
    expect(sameRoundedNote([a, b, c])).toBe("Percentiles are rounded to whole numbers, so Redick and Houston both show the 97th. Redick is listed first because his season is a little closer to this game, but the gap is too small to tell them apart.");
    expect(sameRoundedNote([a, c])).toBeNull();
    expect(sameRoundedNote([{ name: "A B", resemblance: 99 }, { name: "C D", resemblance: 99 }])).toMatch(/^Percentiles stop at the 99th, so B and D both show the 99th\./);
    expect(sameRoundedNote([{ name: "A B", resemblance: null }, { name: "C D", resemblance: null }])).toBeNull();
  });
  it("names the calibration's reference season in the percentile sentence", () => {
    expect(REFERENCE_LABEL).toBe("2025-26");
    expect(cs(97, "Redick\u2019s 2015-16", false)).toBe("97th percentile: this game looked more like Redick\u2019s 2015-16 than 97% of 2025-26 NBA games looked like that player\u2019s own season.");
  });
});

// Owner, Dec 30: headings follow match strength; the percentile explanation sits in "Why this match?".
import { alikeHeading } from "../lib/gameMatch/strength";
import { readFileSync } from "node:fs";
describe("strength-based headings", () => {
  it("never calls a weaker match a strong similarity", () => {
    expect(alikeHeading(97)).toBe("Why they match");
    expect(alikeHeading(86)).toBe("Why they match");
    expect(alikeHeading(80)).toBe("What they share");
    expect(alikeHeading(60)).toBe("Where they overlap");
    expect(alikeHeading(16, true)).toBe("Where they come closest");
    expect(alikeHeading(97, true)).toBe("Where they come closest");
    expect(alikeHeading(null)).toBe("Where they come closest");
  });
  it("keeps the percentile explanation off the main card and names a not-close season's panel", () => {
    const p = readFileSync("components/live/PlayedLike.tsx", "utf8");
    expect(p).not.toMatch(/rank === 0 && <p[^>]*data-match-closeness/);
    expect(readFileSync("components/live/WhyThisMatch.tsx", "utf8")).toContain('weak ? "Why this season?" : "Why this match?"');
  });
});

// PREVIEW (owner, Dec 30 evening): a no-close-match game is led by the discovery, numbers from the existing model only.
import { LOW_HEADLINE, LOW_RARITY, lowStandout } from "../lib/gameMatch/strength";
describe("no close past season: discovery wording", () => {
  const row = (label: string, game: string, season: string, beyond = false) => ({ label, game, season, share: 0.1, beyond });
  it("names measures beyond every season, never one listed as a close number", () => {
    const why = { all: [row("Scoring rate", "53.7", "50.9", true), row("Assist rate", "58.6%", "34.2%", true), row("Turnover rate", "0.0%", "12.5%", true)], differences: [row("Turnover rate", "0.0%", "12.5%")], close: [row("Scoring rate", "53.7", "50.9")] };
    expect(lowStandout(why, "Embiid\u2019s 2023-24")).toBe("Assist rate (58.6%) and turnover rate (0.0%) were outside the range of every qualified season since 1996-97.");
  });
  it("falls back to the largest gaps from the closest season, and says nothing without an explanation", () => {
    const why = { all: [row("Free-throw rate", "0.16", "0.44")], differences: [row("Free-throw rate", "0.16", "0.44")] };
    expect(lowStandout(why, "Wade\u2019s 2008-09")).toBe("Even Wade\u2019s 2008-09, the closest season, was far off on free-throw rate (0.16 vs 0.44).");
    expect(lowStandout(undefined, "x")).toBeNull();
  });
  it("states the quality bound as a rarity among typical games of the reference season", () => {
    expect(LOW_HEADLINE).toBe("No past season played like this");
    expect(LOW_RARITY).toBe("Only about 1 in 20 typical 2025-26 games is this far from every season since 1996-97.");
  });
});
