/**
 * Which seasons a player-specific control may offer, from the player's own records (owner, Phase 2: O'Neal's selectors
 * offered 2011-12 through 2025-26, seasons he never played).
 *
 * The authority is the players index, built from the same player-season records the pages load:
 *   - `seasons`: every season with a displayable record (profile, shot file, career row, Compare, Build a Five);
 *   - `qualified_seasons`: the subset on the Player Map (the similarity pool's qualification rule).
 * Gaps stay gaps (Jordan's 1999-2001 retirement, a season lost to injury), and nothing is ever added because the
 * dataset as a whole covers it. Global date controls (DNA Daily, the map with no player) don't use this.
 */
import { SEASON_MAX, SEASON_MIN } from "./config";
import type { PlayersIndexEntry } from "./types";

/** The features with their own coverage rule. */
export type SeasonFeature = "profile" | "career" | "shots" | "compare" | "lineup" | "map";

/** The seasons a feature can present for this player, oldest first. */
export function playerSeasonOptions(
  entry: (Pick<PlayersIndexEntry, "seasons"> & Partial<Pick<PlayersIndexEntry, "qualified_seasons">>) | null | undefined,
  feature: SeasonFeature,
): number[] {
  if (!entry) return [];
  const source = (feature === "map" ? entry.qualified_seasons : entry.seasons) ?? [];
  return [...new Set(source)].filter((s) => Number.isInteger(s) && s >= SEASON_MIN && s <= SEASON_MAX).sort((a, b) => a - b);
}

export interface ResolvedSeason {
  season: number | null;
  /** "requested": the asked-for season is valid; "default": nothing was asked, so the latest; "replaced": the asked-for
   * season isn't one of the player's, so the latest instead. */
  how: "requested" | "default" | "replaced";
}

/** A requested season if it is one of the options, otherwise the player's latest (the default for a single season). */
export function resolvePlayerSeason(options: readonly number[], requested?: number | null): ResolvedSeason {
  const latest = options.length ? Math.max(...options) : null;
  const asked = requested != null && Number.isFinite(requested);
  if (asked && options.includes(requested!)) return { season: requested!, how: "requested" };
  return { season: latest, how: asked ? "replaced" : "default" };
}

/** Parses a season from a link parameter: a four-digit year, else null (so "abc" or "" read as "not asked"). */
export function seasonParam(raw: string | null | undefined): number | null {
  return raw && /^\d{4}$/.test(raw.trim()) ? Number(raw.trim()) : null;
}
