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
    expect(whyCautions(m, false).join(" ")).toMatch(/^Scoring rate and usage rate in this game went past every qualified season average since 1996-97, so no season matches them exactly\./);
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
    expect(percentileMeaning(tied!).next).toMatch(/season is nearly as close\.$/);
    expect(percentileMeaning(tied!).detail.join(" ")).toMatch(/within what one game can measure/);
    const luka = view("luka60").matches[0];
    expect(percentileMeaning(luka).next).toMatch(/^The next closest, Joel Embiid\u2019s 2023-24 \(66th\), is clearly farther\.$/);
    expect(percentileMeaning(luka, false, "Dončić").main[1]).toBe("It measures historical similarity, not how well Dončić played, and doesn\u2019t mean the two are 83% alike.");
    expect(percentileMeaning({ ...luka, resemblance: 16 }, true, "Flagg").main[0]).toMatch(/was the closest available season, but still a weak comparison for Flagg\u2019s game\.$/);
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

// Owner brief, Dec 30 2026 (and 19:32 adjustments): games below the quality bound lead with the finding; rarity in two
// validated tiers named as test-sample findings; plain "What stood out"; outside the range is not the same as far.
import { LOW_HEADLINE, lowRarity, lowRarityLine, lowStory, rarityTier, RARITY_SOURCE } from "../lib/gameMatch/strength";
import rarityFile from "../lib/gameMatch/rarity.json";
describe("no close historical match: rarity tiers and what stood out", () => {
  const row = (feature: string, label: string, game: string, season: string, beyond = false) => ({ feature, label, game, season, beyond });
  it("two tiers only, each under its cap at the 95% upper bound in every era and in 2025-26", () => {
    expect(LOW_HEADLINE).toBe("No close historical match");
    expect(lowRarity(9.5)).toEqual({ tier: "under1in20", figure: "Fewer than 1 in 20", tail: "qualifying games in our test sample has a historical match this weak." });
    expect(lowRarityLine(14.66)).toBe("Fewer than 1 in 100 qualifying games in our test sample is this hard to compare.");
    expect(rarityTier(13.2)).toBe("under1in100");
    expect(rarityFile.under1in20.distance).toBe(MAX_DISTANCE);
    for (const [tier, cap] of [["under1in20", 1 / 20], ["under1in100", 1 / 100]] as const) {
      const t = rarityFile[tier];
      expect(t.allEras[1]).toBeLessThan(cap);
      expect(t.latestSeason[1]).toBeLessThan(cap);
      for (const e of (rarityFile.byEra as Record<string, { ci: number[] }[]>)[tier]) expect(e.ci[1]).toBeLessThan(cap);
    }
    expect(RARITY_SOURCE).toMatch(/not an exact probability across all NBA history/);
    expect(RARITY_SOURCE).toMatch(/not how well he played/);
  });
  it("Flagg 39/11/10: plain line for fans, numbers in the detail; never a close stat as the standout", () => {
    const why = {
      all: [row("pts_per_100_poss", "Scoring rate", "53.7", "50.9", true), row("ast_percent", "Assist rate", "58.6%", "32.4%", true), row("tov_percent", "Turnover rate", "0.0%", "12.5%", true), row("blk_percent", "Block rate", "10.5%", "4.6%", true)],
      close: [row("pts_per_100_poss", "Scoring rate", "53.7", "50.9")], differences: [row("tov_percent", "Turnover rate", "0.0%", "12.5%")],
      beyond: ["pts_per_100_poss", "ast_percent", "tov_percent", "blk_percent"], beyondHigh: ["pts_per_100_poss", "ast_percent", "blk_percent"],
    };
    const st = lowStory(why, "Flagg", "Embiid\u2019s 2023-24")!;
    expect(st.short).toBe("Flagg piled up assists without a single turnover. His rate of assists and blocks topped every full-season average since 1996-97.");
    expect(st.detail).toMatch(/^In this game: assist rate 58\.6% and block rate 10\.5%, compared with every qualified season average since 1996-97 \(raw values, not era-adjusted\)/);
  });
  it("common zero-stat extremes are not called unusual; poor nights are described, not praised", () => {
    const common = { all: [row("stl_percent", "Steal rate", "0.0%", "1.5%", true), row("ts_percent", "True shooting", "7.2%", "52.0%", true)], differences: [row("ts_percent", "True shooting", "7.2%", "52.0%"), row("f_tr", "Free-throw rate", "0.00", "0.30")], beyond: ["stl_percent", "ts_percent"], beyondHigh: [] };
    expect(lowStory(common, "Clarkson", "Smith\u2019s 2009-10")!.short).toBe("Even the closest season, Smith\u2019s 2009-10, was well off on shooting efficiency and trips to the free-throw line.");
    const tov = { all: [row("tov_percent", "Turnover rate", "45.0%", "12.0%", true)], differences: [], beyond: ["tov_percent"], beyondHigh: ["tov_percent"] };
    expect(lowStory(tov, "Noel", "x")!.short).toBe("Noel turned the ball over at a rate no player has averaged over a full season since 1996-97.");
    const wb = { all: [row("ast_percent", "Assist rate", "74.9%", "40.0%", true)], differences: [], beyond: ["ast_percent"], beyondHigh: ["ast_percent"] };
    expect(lowStory(wb, "Westbrook", "x")!.short).toBe("Westbrook set up teammates at a rate no player has averaged over a full season since 1996-97.");
    expect(lowStory(undefined, "x", "y")).toBeNull();
    const load = { all: [row("pts_per_100_poss", "Scoring rate", "95.7", "42.0", true), row("usg_percent", "Usage rate", "55.8%", "35.2%", true)], differences: [], beyond: ["pts_per_100_poss", "usg_percent"], beyondHigh: ["pts_per_100_poss", "usg_percent"] };
    expect(lowStory(load, "Bryant", "x")!.short).toBe("Bryant carried an extreme scoring load. He went past every full-season average since 1996-97 in both scoring and share of plays.");
  });
  it("Read with care: outside the range is not the same as far from it", () => {
    const m = { why: { all: [row("pts_per_100_poss", "Scoring rate", "53.7", "50.9", true), row("ast_percent", "Assist rate", "58.6%", "32.4%", true)], close: [row("pts_per_100_poss", "Scoring rate", "53.7", "50.9")] } } as unknown as Parameters<typeof whyCautions>[0];
    expect(whyCautions(m, true)).toEqual(["Not a close match: this is the nearest season, not a lookalike.", "Scoring rate and assist rate in this game went past every qualified season average since 1996-97, so no season matches them exactly. Scoring rate is still among the closest measures here: outside the range, but not far from it."]);
  });
});
