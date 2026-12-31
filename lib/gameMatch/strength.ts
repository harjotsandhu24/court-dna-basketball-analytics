import type { MatchView } from "./live";
import { surname } from "@/lib/names";
import calibration from "./calibration.json";

/** The reason given when the game was eligible but no qualified season was close enough (shown as such on Daily). */
export const NO_CONVINCING_MATCH = "no historical season is a convincing match for this game";

/**
 * Wording for an eligible game whose closest season is past the quality bound (MatchView status "nearest"): the season
 * is shown, but never with a strength word, because it is not a close match.
 */
export const NOT_CLOSE_HEADING = "Closest available, for reference";
export const NOT_CLOSE_SHORT = "Not a close match";

/**
 * Honest strength wording for a Style Resemblance percentile, the same bands wherever a match is shown. Kept apart from
 * the model so client components can use it without bundling the calibration.
 *   95+ very close · 85-94 close · 75-84 fair · 52-74 loosely similar · below 52 looser (gsr-8)
 * 52 is the model's quality bound (MAX_DISTANCE) on the percentile scale: a primary match below it is "Not a close
 * match". Validated on held-out games (research/game_match_audit/results/gsr8.json, bands): the median number of the ten
 * measures within one game's noise falls 10 / 9 / 8 / 7 / 6 from very close to below the bar, and the share of matches
 * whose scoring, usage, assist or rebound rate differs by 40%+ rises 21% / 31% / 33% / 45% / 61%. Splitting 52-84 into
 * fair (75-84) and loosely similar (52-74) was tested at the owner's request (Dec 30) and kept because the two groups
 * differ clearly. gsr-7's bands were 95/85/77; the 95 and 85 cuts are kept (stricter cuts tested were not better).
 */
/** The quality bound on the percentile scale (styleResemblance(MAX_DISTANCE); checked in tests/gameMatchGsr8.test.ts). */
export const QUALITY_MIN = 52;
/** The floor of "Fair match" (owner, Dec 30: fair 75-84, loosely similar 52-74). */
export const FAIR_MIN = 75;
export type MatchStrength = "very-close" | "close" | "fair" | "loosely" | "loose";
export const STRENGTH_LABEL: Record<MatchStrength, string> = { "very-close": "Very close match", close: "Close match", fair: "Fair match", loosely: "Loosely similar", loose: "Looser match" };
export function matchStrength(p: number | null): MatchStrength | null {
  if (p == null) return null;
  return p >= 95 ? "very-close" : p >= 85 ? "close" : p >= FAIR_MIN ? "fair" : p >= QUALITY_MIN ? "loosely" : "loose";
}


/**
 * The one-line match classification and percentile used in DNA Daily's text lines, the same on every width:
 * "Very close match · 99th percentile", or "Not a close match · 74th percentile" for a season past the quality bound
 * (never a strength word). The classification is always kept, even when no percentile was computed.
 */
export function strengthLine(p: number | null, weak: boolean, sep = " · "): string {
  const word = weak ? NOT_CLOSE_SHORT : p != null ? STRENGTH_LABEL[matchStrength(p)!] : null;
  const pct = p != null ? `${ordinal(p)} percentile` : null;
  return [word, pct].filter(Boolean).join(sep);
}

/** Short word for a badge: "Very close", "Close", "Fair", "Loosely similar", "Looser". */
export const STRENGTH_WORD: Record<MatchStrength, string> = { "very-close": "Very close", close: "Close", fair: "Fair", loosely: "Loosely similar", loose: "Looser" };

/**
 * The match-strength number in plain words (DNA Daily / Game DNA). The percentile's reference is real 2025-26 games,
 * each measured against that same player's own season (lib/gameMatch/model.ts), so p means: this game sat closer to the
 * matched season than p% of those games sat to their own player's season. Pure, so the wording can be tested.
 *   e.g. "Close match: this game looked more like DeRozan's 2021-22 than 89% of 2025-26 NBA games looked like that player's
 *   own season." The reference season is named (owner, Dec 30 final review: always name the comparison group).
 */
export function closenessSentence(p: number, matchWho: string, withLabel = true): string {
  const s = matchStrength(p)!;
  const body = `this game looked more like ${matchWho} than ${p}% of ${REFERENCE_LABEL} NBA games looked like that player’s own season.`;
  return withLabel ? `${STRENGTH_LABEL[s]}: ${body}` : `${ordinal(p)} percentile: ${body}`;
}
/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
export function ordinal(n: number): string {
  const t = n % 100;
  return `${n}${t >= 11 && t <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;
}
/**
 * What Standout performances says when there is no Played-like match, by the model's actual reason (never "sample too
 * small" for a game the model did run): no close season, a game too small to match, or data not ready (on an older,
 * settled night: a box score the source never completed).
 */
export function playedLikeUnavailable(m: MatchView | null, settled = false): string {
  if (m?.status === "ineligible") return m.reason === NO_CONVINCING_MATCH ? "No past season close enough" : "Too small a sample (needs 20 min, 8 shots)";
  // Older nights won't be revised (owner, Dec 29): name the source gap instead of promising it later.
  if (settled && m?.status === "unavailable") return "Box score incomplete in the source data";
  return "Not available yet";
}

/** The calibration's reference season as shown ("2025-26"): the games the percentile is measured against. */
const REF = (calibration as { referenceSeason: number }).referenceSeason;
export const REFERENCE_LABEL = `${REF - 1}-${String(REF % 100).padStart(2, "0")}`;

/**
 * Why two seasons can show the same percentile in a given order (owner, Dec 30 final review): matches are ranked by the
 * exact distance, the percentile is rounded to a whole number. Null when no two neighbouring matches share a percentile.
 * Shown seasons are near-ties by rule, so it also says the gap can't separate them. Pure, for tests.
 */
export function sameRoundedNote(ms: ReadonlyArray<{ name: string; resemblance: number | null }>): string | null {
  for (let i = 1; i < ms.length; i++) {
    const a = ms[i - 1], b = ms[i];
    if (a.resemblance == null || a.resemblance !== b.resemblance) continue;
    const why = a.resemblance >= 99 ? "Percentiles stop at the 99th" : "Percentiles are rounded to whole numbers";
    return `${why}, so ${surname(a.name)} and ${surname(b.name)} both show the ${ordinal(a.resemblance)}. ${surname(a.name)} is listed first because his season is a little closer to this game, but the gap is too small to tell them apart.`;
  }
  return null;
}

/**
 * The heading over what a game and a season have in common, by match strength (owner, Dec 30: weaker matches are not
 * presented as strong similarities). Close and very close: "Why they match"; fair: "What they share"; loosely similar:
 * "Where they overlap"; a nearest season past the quality bound: "Where they come closest". Copy only.
 */
export function alikeHeading(p: number | null, weak = false): string {
  if (weak) return "Where they come closest";
  const s = p != null ? matchStrength(p) : null;
  if (s === "very-close" || s === "close") return "Why they match";
  if (s === "fair") return "What they share";
  if (s === "loosely") return "Where they overlap";
  return "Where they come closest";
}

/**
 * PREVIEW (owner, Dec 30 evening: present a low match as a discovery, model unchanged). A game whose closest season is
 * past the quality bound is led by what that means, then the closest season for reference, as Shooting DNA already does
 * for an unusual shooting pattern. Every number comes from the existing model:
 *  - the rarity line is the quality bound itself (calibration.maxDistance = the 95th percentile of the closest-season
 *    distance over ordinary 2025-26 games), so a game past it is farther from every season than about 19 in 20 of them;
 *  - the standout line names measures beyond every qualified season (WhyMatch.beyond) with the game's value, else the
 *    two largest gaps from the closest season. Pure, for tests.
 */
export const LOW_HEADLINE = "No past season played like this";
export const LOW_RARITY = `Only about 1 in 20 typical ${REFERENCE_LABEL} games is this far from every season since 1996-97.`;
type LowRow = { label: string; game: string; season: string; share: number; beyond?: boolean };
export function lowStandout(why: { all: LowRow[]; differences: LowRow[]; tendencies?: LowRow[]; close?: LowRow[] } | undefined, seasonWho: string): string | null {
  if (!why) return null;
  // A measure listed as a close number is never also called the standout (no contradiction on the card).
  const near = new Set((why.close ?? []).map((r) => r.label));
  const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0]);
  const lc = (t: string, i: number) => (i ? t.toLowerCase() : t);
  const out = why.all.filter((r) => r.beyond && !near.has(r.label)).slice(0, 2);
  if (out.length) return `${list(out.map((r, i) => `${lc(r.label, i)} (${r.game})`))} ${out.length > 1 ? "were" : "was"} outside the range of every qualified season since 1996-97.`;
  const d = why.differences.slice(0, 2);
  if (!d.length) return null;
  return `Even ${seasonWho}, the closest season, was far off on ${list(d.map((r, i) => `${r.label.toLowerCase()} (${r.game} vs ${r.season})`))}.`;
}
