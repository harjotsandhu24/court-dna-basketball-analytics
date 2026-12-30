/**
 * Pure helpers for Build a Lineup. The lineup offers every display-eligible
 * season (the same pool Explore shows: 250+ minutes); seasons below the
 * comparison cutoff (500 minutes and 20 games) are flagged as small samples.
 * Similarity rankings and qualification rules are not touched here.
 */
import { zToApproxPercentile } from "./stats";
import { playerSeasonOptions } from "./playerSeasons";
import type { PlayerSeasonRecord, PlayersIndexEntry } from "./types";

export const SMALL_SAMPLE_LABEL = "Small sample";
export const SMALL_SAMPLE_NOTE = "Limited playing time. These stats may be less reliable.";

/** Every season Explore offers for this player, oldest first. */
export function lineupSeasons(entry: Pick<PlayersIndexEntry, "seasons">): number[] {
  return playerSeasonOptions(entry, "lineup");
}

/** Latest available season: the default when no season is specified. */
export function latestLineupSeason(entry: Pick<PlayersIndexEntry, "seasons">): number | null {
  const seasons = lineupSeasons(entry);
  return seasons.length ? seasons[seasons.length - 1] : null;
}

/** True for a display-eligible season that is below the comparison cutoff. */
export function isSmallSampleSeason(
  entry: Pick<PlayersIndexEntry, "seasons" | "qualified_seasons">,
  season: number,
): boolean {
  return entry.seasons.includes(season) && !entry.qualified_seasons.includes(season);
}

/** What the "Defensive Activity" trait is built from (analysis/config.py: stl_percent and blk_percent only).
 *  Defensive rebounds are NOT part of it (they feed the separate Rebounding trait), so the note names exactly these two. */
export const DEFENSE_INPUTS_NOTE = "Based on steals and blocks.";

export const LINEUP_DIMENSIONS: ReadonlyArray<{ key: string; label: string; note?: string }> = [
  { key: "Playmaking", label: "Passing & Creation" },
  { key: "Perimeter Profile", label: "Three-Point Shooting" },
  { key: "Rim Pressure", label: "Attacking the Basket" },
  { key: "Rebounding", label: "Rebounding" },
  { key: "Defensive Activity", label: "Defensive box-score signals", note: DEFENSE_INPUTS_NOTE },
  { key: "__ball_dominance", label: "How Much They Handle the Ball" },
];

/** One player's value for a lineup dimension, or null when the stat is missing. */
export function lineupValue(p: PlayerSeasonRecord, key: string): number | null {
  if (key === "__ball_dominance") {
    const usg = p.vector?.usg_percent;
    return typeof usg === "number" && Number.isFinite(usg) ? zToApproxPercentile(usg) : null;
  }
  const v = p.traits?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** True when any lineup stat is missing for this player-season. */
export function hasMissingLineupStats(p: PlayerSeasonRecord): boolean {
  return LINEUP_DIMENSIONS.some((d) => lineupValue(p, d.key) == null);
}

/** Lineup average per dimension; null (never zero) if any selected player lacks that stat. */
export function lineupScores(selected: PlayerSeasonRecord[]): Record<string, number | null> | null {
  if (selected.length === 0) return null;
  const out: Record<string, number | null> = {};
  for (const dim of LINEUP_DIMENSIONS) {
    const vals = selected.map((p) => lineupValue(p, dim.key));
    // Sum in sorted order so the result never depends on who stands where:
    // rearranging the same player-seasons gives bit-for-bit identical scores.
    out[dim.key] = vals.some((v) => v == null) ? null : [...(vals as number[])].sort((a, b) => a - b).reduce((a, b) => a + b, 0) / vals.length;
  }
  return out;
}

/** Plain-language notes; only uses stats that are actually present. */
export function lineupObservations(selected: PlayerSeasonRecord[], scores: Record<string, number | null>): string[] {
  if (selected.length < 3) return [];
  const obs: string[] = [];
  const highUsageCreators = selected.filter((p) => {
    const play = lineupValue(p, "Playmaking");
    const usg = lineupValue(p, "__ball_dominance");
    return play != null && usg != null && play >= 70 && usg >= 70;
  }).length;
  // The count is the description (owner, Dec 29: "Several … (5 of 5)" when all of them qualified).
  if (highUsageCreators >= 2) obs.push(highUsageCreators === selected.length ? `All ${selected.length} selected players handle the ball and create shots often` : `${highUsageCreators} of the ${selected.length} selected players handle the ball and create shots often`);

  const per = scores["Perimeter Profile"];
  const reb = scores["Rebounding"];
  const def = scores["Defensive Activity"];
  const rim = scores["Rim Pressure"];
  if (per != null && per >= 65) obs.push("The lineup takes a lot of three-point shots");
  if (reb != null && reb < 40) obs.push("Fewer rebounds than most players in the dataset");
  if (def != null && def >= 65) obs.push("The lineup produces a high number of steals and blocks");
  // A lineup average, not a count of players, so it says what the average shows.
  if (rim != null && rim >= 65) obs.push("The lineup attacks the basket often");

  const bal = lineupBalance(scores);
  if (bal) obs.push(bal);
  const posGroups = selected.map((p) => p.pos_group);
  if (new Set(posGroups).size === 1) obs.push(`All selected players share one position group (${posGroups[0]})`);
  return obs.slice(0, 6);
}

const labelOf = (key: string) => LINEUP_DIMENSIONS.find((d) => d.key === key)?.label ?? key;
const available = (scores: Record<string, number | null>) =>
  LINEUP_DIMENSIONS.map((d) => ({ key: d.key, label: d.label, v: scores[d.key] })).filter((x): x is { key: string; label: string; v: number } => x.v != null && Number.isFinite(x.v));

/** "Balanced" when every available score is within 25 points of the others; "specialized" past 50. Describes style only. */
export const BALANCED_SPREAD = 25;
export const SPECIALIZED_SPREAD = 50;
export function lineupBalance(scores: Record<string, number | null>): string | null {
  const xs = available(scores);
  if (xs.length < 3) return null;
  const lo = xs.reduce((m, x) => (x.v < m.v ? x : m)), hi = xs.reduce((m, x) => (x.v > m.v ? x : m));
  const spread = hi.v - lo.v;
  if (spread <= BALANCED_SPREAD) return `Balanced: every score sits between ${Math.round(lo.v)} and ${Math.round(hi.v)}`;
  if (spread >= SPECIALIZED_SPREAD) return `Specialized: from ${Math.round(lo.v)} in ${lo.label.toLowerCase()} to ${Math.round(hi.v)} in ${hi.label.toLowerCase()}`;
  return null;
}

/**
 * The identity card's lead (owner, Dec 30 audit): what the group leans on most and, when one score is clearly low
 * (under 40), what it leans on least. From the same six scores; no claim about fit or winning. The Dec 30 audit found
 * none of these scores, nor the number of ball-dominant creators, predicts winning on real teams, so the lead describes
 * style and never warns.
 */
export const LEAST_BELOW = 40;
export function lineupTakeaway(scores: Record<string, number | null>): string | null {
  const xs = available(scores).sort((a, b) => b.v - a.v);
  if (!xs.length) return null;
  const top = xs.slice(0, 2).map((x) => x.label.toLowerCase());
  const low = xs[xs.length - 1];
  const least = xs.length > 2 && low.v < LEAST_BELOW ? `, and least on ${labelOf(low.key).toLowerCase()}` : "";
  return `This group leans most on ${top.join(" and ")}${least}.`;
}
