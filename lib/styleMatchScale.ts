/**
 * What a Style Match score means, in plain words -- read off the real score distribution, not invented thresholds.
 *
 * Style Match (lib/similarity.ts) is 100 minus 20x the weighted RMS distance between two season-standardized
 * 12-feature vectors. It is not a percentage and it does not start at 0: two random player-seasons already score
 * about 74. So "69 out of 100" on its own reads as "fairly alike" when it is actually below a typical pair.
 *
 * PAIR_SCORE_PERCENTILES is the score distribution over 1,000,000 random pairs of different players drawn from the
 * 10,121 qualified player-seasons (1996-97 to 2025-26; seeded and reproducible, re-checked by
 * tests/styleMatchScale.test.ts and rebuilt by research/player_dna_v2/pair_table.audit.ts after the Dec 30, 2026 weight
 * change). Entry p is the score at the p-th percentile, so a score's percentile is "more alike than p% of all pairs".
 *
 * Bands (Dec 30, 2026 audit: under the old random-pair bands every player's closest match was "Very similar"):
 *  - "Very similar styles": at least VERY_SIMILAR_MIN, the score of the 10% most alike consecutive seasons of the same
 *    player (7,814 qualified back-to-back pairs). As alike as a player's most consistent back-to-back seasons.
 *    About half of all closest matches reach it.
 *  - "Similar styles": the top 10% of random pairs (p90 and up)
 *  - "Some similarities, some differences": the middle (p25 to p90)
 *  - "Different playing styles": the bottom quarter (below p25)
 * The score itself is unchanged; this only describes where it falls.
 *
 * This is a separate measure from DNA Daily's "percentile match", which ranks one game against past seasons
 * (lib/gameMatch). The two numbers are not on the same scale.
 */
export const PAIR_SCORE_PERCENTILES: readonly number[] = [31.3, 49.3, 52.2, 54.1, 55.5, 56.7, 57.7, 58.6, 59.4, 60.1, 60.8, 61.4, 62, 62.5, 63.1, 63.5, 64, 64.5, 64.9, 65.3, 65.7, 66.1, 66.4, 66.8, 67.1, 67.5, 67.8, 68.1, 68.4, 68.8, 69.1, 69.3, 69.6, 69.9, 70.2, 70.5, 70.7, 71, 71.3, 71.5, 71.8, 72, 72.3, 72.5, 72.8, 73, 73.2, 73.5, 73.7, 73.9, 74.2, 74.4, 74.6, 74.8, 75.1, 75.3, 75.5, 75.7, 76, 76.2, 76.4, 76.6, 76.9, 77.1, 77.3, 77.5, 77.8, 78, 78.2, 78.4, 78.7, 78.9, 79.1, 79.3, 79.6, 79.8, 80.1, 80.3, 80.6, 80.8, 81.1, 81.3, 81.6, 81.9, 82.1, 82.4, 82.7, 83, 83.4, 83.7, 84, 84.4, 84.8, 85.2, 85.7, 86.2, 86.8, 87.5, 88.3, 89.6, 97];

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

/** Score of the 10% most alike consecutive seasons of the same player (research/player_dna_v2/results/pair_table.json). */
export const VERY_SIMILAR_MIN = 93.9;
export type StyleMatchBand = "very" | "similar" | "some" | "different";

export function styleMatchBand(score: number): { band: StyleMatchBand; label: string; percentile: number } {
  const percentile = styleMatchPercentile(score);
  if (score >= VERY_SIMILAR_MIN) return { band: "very", label: "Very similar styles", percentile };
  if (percentile >= 90) return { band: "similar", label: "Similar styles", percentile };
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
