import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { similarityIndex } from "../lib/similarity";
import { PAIR_SCORE_PERCENTILES, styleMatchBand, styleMatchPercentile, styleMatchContext } from "../lib/styleMatchScale";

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
  it("labels follow the distribution's quartiles and top decile", () => {
    expect(styleMatchBand(69)).toMatchObject({ band: "some", percentile: 30 }); // Kidd 2001-02 vs Durant 2007-08
    expect(styleMatchBand(90).band).toBe("very");
    expect(styleMatchBand(82).band).toBe("similar");
    expect(styleMatchBand(60).band).toBe("different");
    expect(styleMatchContext(69)).toBe("More alike than 30% of player pairs since 1996-97");
  });
  it("does not change the score itself", () => {
    const a = rows[0].vector, b = rows[1].vector;
    const before = similarityIndex(a, b);
    styleMatchBand(before);
    expect(similarityIndex(a, b)).toBe(before);
  });
});
