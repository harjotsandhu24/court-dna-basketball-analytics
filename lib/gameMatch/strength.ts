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


/** Short word for a badge: "Very close", "Close", "Fair", "Looser". */
export const STRENGTH_WORD: Record<MatchStrength, string> = { "very-close": "Very close", close: "Close", fair: "Fair", loose: "Looser" };

/**
 * The match-strength number in plain words (DNA Daily / Game DNA). The percentile's reference is real 2025-26 games,
 * each measured against that same player's own season (lib/gameMatch/model.ts), so p means: this game sat closer to the
 * matched season than p% of those games sat to their own player's season. Pure, so the wording can be tested.
 *   e.g. "Close match: this game looked more like DeRozan's 2021-22 than 89% of NBA games look like the player's own season."
 */
export function closenessSentence(p: number, matchWho: string, withLabel = true): string {
  const s = matchStrength(p)!;
  const body = `this game looked more like ${matchWho} than ${p}% of NBA games look like the player’s own season.`;
  return withLabel ? `${STRENGTH_LABEL[s]}: ${body}` : `${ordinal(p)} percentile: ${body}`;
}
/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
export function ordinal(n: number): string {
  const t = n % 100;
  return `${n}${t >= 11 && t <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
}
