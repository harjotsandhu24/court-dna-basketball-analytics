import type { MatchView } from "./live";
import { surname } from "@/lib/names";
import calibration from "./calibration.json";
import rarity from "./rarity.json";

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
 * A game below the quality bound (owner brief, Dec 30 2026): led by the finding, then the closest season for reference.
 * Copy only: the match model is unchanged. Rarity comes from research/game_match_audit/rarity.audit.ts (lib/gameMatch/
 * rarity.json): individual "1 in N" figures were not reliable, so there are two conservative tiers, each true (95% upper
 * bound) both across all eras since 1996-97 and in the latest full season.
 */
export const LOW_HEADLINE = "No close historical match";
type Tier = { distance: number; statement: string; tail: string };
type RarityFile = { under1in20: Tier; under1in100: Tier; rareBeyond: { high: string[]; low: string[] }; sample: { games: number; latestSeasonGames: number } };
const RARITY = rarity as unknown as RarityFile;
export type RarityTier = "under1in100" | "under1in20";
/** Which validated tier a game below the quality bound falls in (distance = the exact closest-season distance). */
export function rarityTier(distance: number | null | undefined): RarityTier {
  return distance != null && distance >= RARITY.under1in100.distance ? "under1in100" : "under1in20";
}
/** The rarity figure ("Fewer than 1 in 100") and the rest of the sentence, naming the test sample it comes from. */
export function lowRarity(distance: number | null | undefined): { tier: RarityTier; figure: string; tail: string } {
  const tier = rarityTier(distance);
  return { tier, figure: RARITY[tier].statement, tail: RARITY[tier].tail };
}
export const lowRarityLine = (distance: number | null | undefined) => { const r = lowRarity(distance); return `${r.figure} ${r.tail}`; };
/** What the rarity figure is, for the expandable section: a finding from the validation sample, not an NBA-wide probability. */
export const RARITY_SOURCE = `Measured on ${RARITY.sample.games.toLocaleString("en-US")} randomly sampled qualifying games from every season since 1996-97 and checked on ${RARITY.sample.latestSeasonGames.toLocaleString("en-US")} games from ${REFERENCE_LABEL}. It held in every era we tested, allowing for sample size. It is a finding from that test data, not an exact probability across all NBA history, and it says how hard the game is to compare, not how well he played.`;

const STORY_LABEL: Record<string, string> = {
  pts_per_100_poss: "scoring rate", usg_percent: "share of team plays", f_tr: "free throws per shot", percent_fga_from_x3p_range: "share of shots from three",
  ast_percent: "assist rate", tov_percent: "turnover rate", trb_percent: "rebound rate", blk_percent: "block rate", ts_percent: "true shooting", stl_percent: "steal rate",
};
/** Plain basketball words for the casual line: "assists", "blocks"... */
const FAN_WORD: Record<string, string> = {
  pts_per_100_poss: "scoring", usg_percent: "share of plays", f_tr: "trips to the free-throw line", percent_fga_from_x3p_range: "three-point attempts",
  ast_percent: "assists", tov_percent: "turnovers", trb_percent: "rebounding", blk_percent: "blocks", ts_percent: "shooting efficiency", stl_percent: "steals",
};
type StoryRow = { feature: string; label: string; game: string; season: string; beyond?: boolean };
type StoryWhy = { all: StoryRow[]; close?: StoryRow[]; differences: StoryRow[]; beyond?: string[]; beyondHigh?: string[] };
const andList = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "");
/**
 * "What stood out", from the model's own results only (owner, Dec 30: simple for casual fans; definitions in the
 * expandable section). A stat is called out as past every qualified season average only where that happens in at most
 * 2% of qualifying games (rarity.json rareBeyond: zero steals or very few turnovers go past every season average far more
 * often, so they are never presented as unusual on their own). A stat the card lists as a close number is never also the
 * standout. Extremes are described, not praised. Season averages are raw values, not era-adjusted. With no such stat, the
 * largest gaps from the closest season are named. `short` is the card line; `detail` has the numbers. Pure, for tests.
 */
export function lowStory(why: StoryWhy | undefined, gameName: string, seasonWho: string): { short: string; detail: string } | null {
  if (!why) return null;
  const close = new Set((why.close ?? []).map((r) => r.feature));
  const row = (f: string) => why.all.find((r) => r.feature === f);
  const high = (why.beyondHigh ?? []).filter((f) => RARITY.rareBeyond.high.includes(f) && !close.has(f)).slice(0, 2);
  const low = (why.beyond ?? []).filter((f) => !(why.beyondHigh ?? []).includes(f) && RARITY.rareBeyond.low.includes(f) && !close.has(f)).slice(0, 2);
  const zeroTov = row("tov_percent")?.game === "0.0%";
  const lead = high.includes("ast_percent") && zeroTov ? `${gameName} piled up assists without a single turnover.`
    : high.includes("pts_per_100_poss") && high.includes("usg_percent") ? `${gameName} carried an extreme scoring load.`
    : null;
  const SINCE = "any player has averaged over a full season since 1996-97";
  const ONE_HIGH: Record<string, string> = {
    ast_percent: `set up teammates at a rate no player has averaged over a full season since 1996-97`, blk_percent: `blocked shots at a rate no player has averaged over a full season since 1996-97`,
    pts_per_100_poss: `scored at a pace no player has averaged over a full season since 1996-97`, tov_percent: `turned the ball over at a rate no player has averaged over a full season since 1996-97`,
    usg_percent: `used a bigger share of his team's plays than ${SINCE}`, trb_percent: `grabbed a bigger share of rebounds than ${SINCE}`,
    percent_fga_from_x3p_range: `took a bigger share of his shots from three than ${SINCE}`, f_tr: `got to the free-throw line more often per shot than ${SINCE}`,
  };
  const ONE_LOW: Record<string, string> = {
    pts_per_100_poss: `scored at a slower pace than ${SINCE}`, usg_percent: `used a smaller share of his team's plays than ${SINCE}`,
    percent_fga_from_x3p_range: `took a smaller share of his shots from three than ${SINCE}`, blk_percent: `blocked fewer shots than ${SINCE}`,
  };
  const subj = lead ? "He" : gameName;
  const SHARE = ["usg_percent", "percent_fga_from_x3p_range", "f_tr"];
  const sentence = (fs: string[], dir: "high" | "low") => fs.length < 2
    ? `${subj} ${(dir === "high" ? ONE_HIGH : ONE_LOW)[fs[0]]}.`
    : fs.some((f) => SHARE.includes(f))
      ? `${subj} went ${dir === "high" ? "past" : "below"} every full-season average since 1996-97 in both ${andList(fs.map((f) => FAN_WORD[f]))}.`
      : `${lead ? "His" : `${gameName}\u2019s`} rate of ${andList(fs.map((f) => FAN_WORD[f]))} ${dir === "high" ? "topped" : "fell below"} every full-season average since 1996-97.`;
  const bits: string[] = [];
  if (high.length) bits.push(sentence(high, "high"));
  if (low.length) bits.push(sentence(low, "low").replace(/^He /, high.length ? "He also " : "He "));
  const nums = [...high, ...low].map((f) => `${STORY_LABEL[f]} ${row(f)?.game ?? "?"}`);
  if (bits.length) {
    return { short: [lead, ...bits].filter(Boolean).join(" "), detail: `In this game: ${andList(nums)}, compared with every qualified season average since 1996-97 (raw values, not era-adjusted). A stat is mentioned only when fewer than 2% of qualifying games go past every season average on it.` };
  }
  const d = why.differences.slice(0, 2);
  if (!d.length) return lead ? { short: lead, detail: "" } : null;
  return {
    short: `Even the closest season, ${seasonWho}, was well off on ${andList(d.map((r) => FAN_WORD[r.feature] ?? r.label.toLowerCase()))}.`,
    detail: `In this game against ${seasonWho}: ${andList(d.map((r) => `${STORY_LABEL[r.feature] ?? r.label.toLowerCase()} ${r.game} vs ${r.season}`))}. These carry the largest shares of the distance between them.`,
  };
}
