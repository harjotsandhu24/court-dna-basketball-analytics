/**
 * What a Style Match score means, in plain words -- read off the real score distribution, not invented thresholds.
 *
 * Style Match (lib/similarity.ts) is 100 minus 20x the weighted RMS distance between two season-standardized
 * 12-feature vectors. It is not a percentage and it does not start at 0: two random player-seasons already score
 * about 74. So "69 out of 100" on its own reads as "fairly alike" when it is actually below a typical pair.
 *
 * PAIR_SCORE_PERCENTILES is the score distribution over 1,000,000 random pairs of different players drawn from the
 * 10,121 qualified player-seasons (1996-97 to 2025-26; seeded and reproducible, re-checked by
 * tests/styleMatchScale.test.ts). Entry p is the score at the p-th percentile, so a score's percentile is "more alike
 * than p% of all pairs". The plain-language bands are that distribution's own landmarks:
 *  - top 10% of pairs (p90 and up)   "Very similar styles"
 *  - p75 to p90                      "Similar styles"
 *  - the middle half (p25 to p75)    "Some similarities, some differences" (a typical pair)
 *  - bottom quarter (below p25)      "Different playing styles"
 * The score itself is unchanged; this only describes where it falls.
 *
 * This is a separate measure from DNA Daily's "percentile match", which ranks one game against past seasons
 * (lib/gameMatch). The two numbers are not on the same scale.
 */
export const PAIR_SCORE_PERCENTILES: readonly number[] = [34, 50.3, 52.9, 54.7, 56, 57.1, 58.1, 58.9, 59.7, 60.4, 61, 61.6, 62.1, 62.6, 63.1, 63.6, 64, 64.5, 64.9, 65.3, 65.7, 66, 66.4, 66.7, 67.1, 67.4, 67.7, 68, 68.3, 68.6, 68.9, 69.2, 69.5, 69.8, 70.1, 70.3, 70.6, 70.9, 71.1, 71.4, 71.6, 71.9, 72.1, 72.4, 72.6, 72.8, 73.1, 73.3, 73.5, 73.8, 74, 74.2, 74.5, 74.7, 74.9, 75.1, 75.3, 75.6, 75.8, 76, 76.2, 76.5, 76.7, 76.9, 77.1, 77.4, 77.6, 77.8, 78, 78.3, 78.5, 78.7, 79, 79.2, 79.4, 79.7, 79.9, 80.2, 80.4, 80.7, 80.9, 81.2, 81.5, 81.7, 82, 82.3, 82.6, 82.9, 83.2, 83.6, 83.9, 84.3, 84.7, 85.1, 85.6, 86.1, 86.7, 87.4, 88.3, 89.6, 96.3];

/** Percent of random player-season pairs that this Style Match score is more alike than (0-100, whole number). */
export function styleMatchPercentile(score: number): number {
  const t = PAIR_SCORE_PERCENTILES;
  if (score <= t[0]) return 0;
  if (score >= t[100]) return 100;
  let p = 0;
  while (p < 100 && t[p + 1] <= score) p++;
  const lo = t[p], hi = t[p + 1];
  return Math.min(100, Math.floor(p + (hi > lo ? (score - lo) / (hi - lo) : 0)));
}

export type StyleMatchBand = "very" | "similar" | "some" | "different";

export function styleMatchBand(score: number): { band: StyleMatchBand; label: string; percentile: number } {
  const percentile = styleMatchPercentile(score);
  if (percentile >= 90) return { band: "very", label: "Very similar styles", percentile };
  if (percentile >= 75) return { band: "similar", label: "Similar styles", percentile };
  if (percentile >= 25) return { band: "some", label: "Some similarities, some differences", percentile };
  return { band: "different", label: "Different playing styles", percentile };
}

/** One short line, e.g. "More alike than 30% of player pairs since 1996-97" (pairs of two players' seasons). */
export function styleMatchContext(score: number): string {
  const p = styleMatchPercentile(score);
  if (p >= 99) return "More alike than 99% of player pairs since 1996-97";
  if (p <= 0) return "Less alike than almost any two players since 1996-97";
  return `More alike than ${p}% of player pairs since 1996-97`;
}
