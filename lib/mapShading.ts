/**
 * Similarity shading (owner, Dec 30, 2026, option C): with a player selected, every other dot keeps its position and
 * colour but its opacity follows its Style Match with him, so true similarity shows wherever it sits on the map (the
 * Dec 30 audit found only about a quarter of a player's nearest map dots are among his ten closest Style Matches).
 * Tiers are the Style Match pair percentiles; the faintest tier stays clearly visible and every dot stays selectable.
 */
export function similarityShade(pairPercentile: number): number {
  return pairPercentile >= 90 ? 1 : pairPercentile >= 75 ? 0.78 : pairPercentile >= 50 ? 0.55 : 0.38;
}
