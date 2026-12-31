/**
 * COURT DNA — analytical configuration (TypeScript mirror).
 *
 * This MUST stay in exact sync with analysis/config.py. Both are the same
 * project's single source of truth for weights/thresholds, expressed twice
 * because the similarity engine runs client-side in the browser (no
 * server round-trip) while the data pipeline runs in Python. See
 * tests/similarity.parity.test.ts for the automated check that the two
 * implementations agree, and docs/methodology.md for the human-readable
 * explanation of every value below.
 */

import meta from "../public/data/meta.json";

/**
 * The completed seasons in the archive, read from the exported data itself (public/data/meta.json, written by
 * analysis/step6_export_frontend_data.py), so every range and count on the site follows the data actually shipped.
 * Season numbers are END years (1997 = 1996-97). The live season in progress (lib/live) is never part of this range.
 */
export const SEASON_MIN: number = meta.season_range[0]; // 1996-97 in the current export
export const SEASON_MAX: number = meta.season_range[1]; // 2025-26 in the current export

export function seasonLabel(seasonEndYear: number): string {
  const start = seasonEndYear - 1;
  return `${start}-${String(seasonEndYear).slice(-2)}`;
}

/** The archive's span in words, derived from SEASON_MIN/SEASON_MAX so copy updates when a season is added. */
export const SEASON_COUNT = SEASON_MAX - SEASON_MIN + 1;
export const SEASON_RANGE = `${seasonLabel(SEASON_MIN)} to ${seasonLabel(SEASON_MAX)}`;

export const GALAXY_MIN_MINUTES = 500;
export const GALAXY_MIN_GAMES = 20;
export const CAREER_DISPLAY_MIN_MINUTES = 250;

export interface FeatureGroup {
  name: string;
  weight: number;
  features: readonly string[];
}

/**
 * Equal feature weights since Dec 30, 2026 (each of the 12 features 1/12; a group's weight is its feature count / 12).
 * Held-out test (research/player_dna_v2/compare.py): own next season in the top 5% 87.4% vs 86.0% with the former
 * 0.20/0.10/0.25/0.20/0.10/0.15 group weights, better in every era, position and minutes band. Mirrors analysis/config.py.
 */
export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  { name: "Scoring load", weight: 2 / 12, features: ["pts_per_100_poss", "usg_percent"] },
  { name: "Efficiency", weight: 1 / 12, features: ["ts_percent"] },
  {
    name: "Shot profile",
    weight: 4 / 12,
    features: ["f_tr", "avg_dist_fga", "percent_fga_from_x0_3_range", "percent_fga_from_x3p_range"],
  },
  { name: "Playmaking / turnover style", weight: 2 / 12, features: ["ast_percent", "tov_percent"] },
  { name: "Rebounding", weight: 1 / 12, features: ["trb_percent"] },
  { name: "Defensive activity", weight: 2 / 12, features: ["stl_percent", "blk_percent"] },
];

export const SIMILARITY_FEATURES: readonly string[] = FEATURE_GROUPS.flatMap((g) => g.features);

export const FEATURE_WEIGHTS: Readonly<Record<string, number>> = Object.fromEntries(
  FEATURE_GROUPS.flatMap((g) => g.features.map((f) => [f, g.weight / g.features.length])),
);

/** Winsorization percentiles, applied within each season's qualified cohort before standardizing (step3). */
export const WINSOR_LOWER_PCTILE = 0.01;
export const WINSOR_UPPER_PCTILE = 0.99;

export const SIMILARITY_SCALE = 20;
export const ERA_WINDOW_SEASONS = 5;

export const TRAIT_DIMENSIONS = [
  "Scoring",
  "Efficiency",
  "Playmaking",
  "Rebounding",
  "Defensive Activity",
  "Rim Pressure",
  "Perimeter Profile",
] as const;
export type TraitDimension = (typeof TRAIT_DIMENSIONS)[number];

export const FEATURE_LABELS: Readonly<Record<string, string>> = {
  pts_per_100_poss: "Scoring rate (per 100)",
  usg_percent: "Usage rate",
  ts_percent: "True shooting %",
  f_tr: "Free-throw rate",
  avg_dist_fga: "Average shot distance",
  percent_fga_from_x0_3_range: "Rim attempt share",
  percent_fga_from_x3p_range: "Three-point attempt share",
  ast_percent: "Assist rate",
  tov_percent: "Turnover rate",
  trb_percent: "Rebound rate",
  stl_percent: "Steal rate",
  blk_percent: "Block rate",
};
