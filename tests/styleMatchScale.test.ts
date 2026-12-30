import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { similarityIndex } from "../lib/similarity";
import { PAIR_SCORE_PERCENTILES, styleMatchBand, styleMatchPercentile, styleMatchContext, VERY_SIMILAR_MIN } from "../lib/styleMatchScale";

const pool = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "public", "data", "similarity_pool.json"), "utf8"));
const rows: { player_id: string; vector: Record<string, number> }[] = Array.isArray(pool) ? pool : pool.players ?? pool.entries ?? Object.values(pool);

describe("Style Match interpretation (score distribution, Dec 2026)", () => {
  it("the stored percentile table matches the live score distribution", () => {
    // Re-draw an independent seeded sample and check the landmarks within sampling error.
    let seed = 99; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const s: number[] = [];
    while (s.length < 200000) { const i = Math.floor(r() * rows.length), j = Math.floor(r() * rows.length); if (rows[i].player_id !== rows[j].player_id) s.push(similarityIndex(rows[i].vector, rows[j].vector)); }
    s.sort((a, b) => a - b);
    for (const p of [10, 25, 50, 75, 90]) expect(Math.abs(s[Math.floor((p / 100) * (s.length - 1))] - PAIR_SCORE_PERCENTILES[p]), `p${p}`).toBeLessThan(0.3);
  });
  it("the table is monotonic and the percentile function is too", () => {
    for (let p = 1; p <= 100; p++) expect(PAIR_SCORE_PERCENTILES[p]).toBeGreaterThanOrEqual(PAIR_SCORE_PERCENTILES[p - 1]);
    let last = -1; for (let x = 30; x <= 100; x += 0.5) { const p = styleMatchPercentile(x); expect(p).toBeGreaterThanOrEqual(last); last = p; }
  });
  it("labels: very similar = a player's most consistent back-to-back seasons; similar = top 10% of pairs; quartile below", () => {
    expect(VERY_SIMILAR_MIN).toBe(93.9);
    expect(styleMatchBand(94).band).toBe("very");
    expect(styleMatchBand(93.8).band).toBe("similar");
    expect(styleMatchBand(PAIR_SCORE_PERCENTILES[90]).band).toBe("similar");
    expect(styleMatchBand(PAIR_SCORE_PERCENTILES[90] - 0.2).band).toBe("some");
    expect(styleMatchBand(PAIR_SCORE_PERCENTILES[25]).band).toBe("some");
    expect(styleMatchBand(PAIR_SCORE_PERCENTILES[25] - 0.2).band).toBe("different");
    expect(styleMatchContext(69)).toMatch(/^More alike than \d+% of player pairs since 1996-97$/);
  });
  // Dec 30 audit: under the old random-pair bands 100% of closest matches were "Very similar".
  it("not every closest match is very similar (about half reach the bar)", () => {
    const sample = rows.filter((_, i) => i % 40 === 0);
    let very = 0;
    for (const a of sample) {
      let best = -1;
      for (const b of rows) if (b.player_id !== a.player_id) best = Math.max(best, similarityIndex(a.vector, b.vector));
      if (styleMatchBand(best).band === "very") very++;
    }
    const share = very / sample.length;
    expect(share).toBeGreaterThan(0.35);
    expect(share).toBeLessThan(0.65);
  });
  it("does not change the score itself", () => {
    const a = rows[0].vector, b = rows[1].vector;
    const before = similarityIndex(a, b);
    styleMatchBand(before);
    expect(similarityIndex(a, b)).toBe(before);
  });
});
