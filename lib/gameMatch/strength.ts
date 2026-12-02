/**
 * Honest strength wording for a Style Resemblance percentile, the same bands wherever a match is shown. Kept apart from
 * the model so client components can use it without bundling the calibration.
 *   95+ very close · 85-94 close · 77-84 fair (77 is the quality bar for a primary match) · below 77 looser
 */
export type MatchStrength = "very-close" | "close" | "fair" | "loose";
export const STRENGTH_LABEL: Record<MatchStrength, string> = { "very-close": "Very close match", close: "Close match", fair: "Fair match", loose: "Looser match" };
export function matchStrength(p: number | null): MatchStrength | null {
  if (p == null) return null;
  return p >= 95 ? "very-close" : p >= 85 ? "close" : p >= 77 ? "fair" : "loose";
}

