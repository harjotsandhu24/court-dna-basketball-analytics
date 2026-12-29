export interface BasicStats {
  pts: number | null;
  trb: number | null;
  ast: number | null;
  stl: number | null;
  blk: number | null;
  fg_percent: number | null;
  x3p_percent: number | null;
  ft_percent: number | null;
}

import type { LocationsSummary } from "./shotLocations";

export interface ShotDna {
  /** Present only when validated shot-location records exist for this player-season. */
  locations?: LocationsSummary;
  percent_fga_from_x0_3_range: number | null;
  percent_fga_from_x3_10_range: number | null;
  percent_fga_from_x10_16_range: number | null;
  percent_fga_from_x16_3p_range: number | null;
  percent_fga_from_x3p_range: number | null;
  /** Season total FGA / FGM (Basketball-Reference totals; canonical aggregate row for traded players). */
  fga?: number | null;
  fg?: number | null;
  /** Sum of the five source band shares (not normalized) and whether it is consistent with 3-decimal rounding. */
  shares_total?: number | null;
  distribution_status?: "ok" | "incomplete" | "overallocated" | "missing";
  fg_percent_from_x0_3_range: number | null;
  fg_percent_from_x3_10_range: number | null;
  fg_percent_from_x10_16_range: number | null;
  fg_percent_from_x16_3p_range: number | null;
  fg_percent_from_x3p_range: number | null;
  avg_dist_fga: number | null;
  percent_assisted_x2p_fg: number | null;
  percent_assisted_x3p_fg: number | null;
  percent_dunks_of_fga: number | null;
  percent_corner_3s_of_3pa: number | null;
  corner_3_point_percent: number | null;
}

export interface CareerInfo {
  ht_in_in: number | null;
  wt: number | null;
  birth_date: string | null;
  hof: boolean;
  from_year: number | null;
  to_year: number | null;
}

export interface GalaxyPoint {
  x: number;
  y: number;
}

export interface PlayerSeasonRecord {
  player_id: string;
  player: string;
  season: number;
  season_label: string;
  team: string;
  pos: string;
  pos_group: string;
  age: number | null;
  g: number | null;
  gs: number | null;
  mp: number | null;
  qualified: boolean;
  small_sample: boolean;
  basic: BasicStats;
  vector: Record<string, number | null>;
  traits: Record<string, number | null>;
  archetype: string;
  trait_tags: string[];
  shot_dna: ShotDna;
  galaxy: GalaxyPoint | null;
  career: CareerInfo;
  team_stints: string[];
}

export interface PlayersIndexEntry {
  name: string;
  seasons: number[];
  qualified_seasons: number[];
  latest_team: string;
}

export type PlayersIndex = Record<string, PlayersIndexEntry>;

export interface GalaxyPointFull {
  player_id: string;
  player: string;
  archetype: string;
  pos_group: string;
  x: number;
  y: number;
}

export interface GalaxySeasonData {
  season: number;
  points: GalaxyPointFull[];
  variance_explained: number[];
}

export interface DatasetMeta {
  season_range: [number, number];
  season_range_label: [string, string];
  unique_players: number;
  unique_players_note: string;
  unique_players_all_samples: number;
  canonical_player_seasons_all_samples: number;
  canonical_player_seasons: number;
  qualified_comparison_player_seasons: number;
  display_eligible_player_seasons: number;
  small_sample_player_seasons: number;
  qualification_thresholds: {
    comparison_pool_min_minutes: number;
    comparison_pool_min_games: number;
    career_display_min_minutes: number;
  };
  source_checksums: Record<string, string>;
}

/** A season he played under the analytics' 250-minute floor: per-game box score only (no percentiles or archetype). */
export interface BasicSeason {
  season: number;
  season_label: string;
  team: string;
  teams: string[];
  g: number;
  mpg: number | null;
  basic: { pts: number | null; trb: number | null; ast: number | null; stl: number | null; blk: number | null; fg_percent: number | null; x3p_percent: number | null; ft_percent: number | null };
  coverage: "basic";
}

/** One measured stat for a season: [value, rank, of, tied] — rank among that season's eligible players (500+ min,
 *  20+ games), highest first (turnover rate: lowest first); rank/of/tied are null when he isn't in that group
 *  (scripts/build_career_explain.py). */
export type ExplainStat = [number, number | null, number | null, boolean | null];
export type ExplainStatKey = "pts" | "ast" | "trb" | "stl" | "blk" | "pts100" | "usg" | "ts" | "ast_pct" | "tov_pct" | "trb_pct" | "stl_pct" | "blk_pct" | "ftr" | "rim" | "three" | "dist";
/** Per season label (e.g. "2026"), the measured stats a player's archetype explanation may cite. */
export type CareerExplain = Record<string, Partial<Record<ExplainStatKey, ExplainStat>>>;
/** Season scoring baseline: AVERAGE (arithmetic mean) PPG of that season's eligible players (500+ min, 20+ games);
 *  scripts/build_season_benchmarks.py. */
export type SeasonBenchmarks = Record<string, { mean_ppg: number; mean_ppg_exact: number; n: number; rule: string }>;
/** Per season, the arithmetic mean of each measured stat over the eligible players, plus their count
 *  (scripts/build_career_explain.py). */
export type SeasonAverages = Record<string, { n: number } & Partial<Record<ExplainStatKey, number>>>;
