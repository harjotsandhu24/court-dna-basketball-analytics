import { nonzeroPct } from "@/lib/format";
/**
 * Player vs eligible players, in actual numbers (owner, Phase 2 final review, Dec 10): for a measured statistic, the
 * player's value, the eligible-player AVERAGE and his RANK. Shared by the Playing Style rows and the archetype cards.
 *
 * Three different things, never interchanged:
 *  - value:   the measured statistic for that season (scripts/build_career_explain.py, from the pipeline's source CSVs).
 *  - average: the arithmetic mean of that statistic over the same season's eligible players (500+ minutes, 20+ games),
 *             each player counted once (public/data/season_averages.json). Not a median, not the 50th percentile, and
 *             not a league-wide aggregate weighted by minutes or attempts.
 *  - rank:    his position among those eligible players, highest first (turnover rate: lowest first), ties shared.
 *             Only for eligible players.
 * The Playing Style percentiles are a fourth thing (a rating built from these measurements) and stay on their own bars.
 */
import type { TraitDimension } from "./config";
import type { ExplainStat, ExplainStatKey } from "./types";

export interface MeasureDef {
  name: string;
  /** A shorter name for narrow columns. */
  short: string;
  fmt: (v: number) => string;
  /** Fewer is better (turnovers): ranked lowest first. */
  lowerBetter?: boolean;
}

/** The measured inputs of each Playing Style rating (analysis/step3_features_traits.py, lib/config.ts), in order. */
export const RATING_INPUTS: Record<TraitDimension, ExplainStatKey[]> = {
  Scoring: ["usg", "pts100"],
  Efficiency: ["ts"],
  Playmaking: ["ast_pct", "tov_pct"],
  Rebounding: ["trb_pct"],
  "Defensive Activity": ["stl_pct", "blk_pct"],
  "Rim Pressure": ["rim", "ftr"],
  "Perimeter Profile": ["three", "dist"],
};

/** Each input's weight in its rating (step3): equal, except Playmaking (assist rate 75%, turnover rate 25%). */
export const INPUT_WEIGHT: Partial<Record<ExplainStatKey, string>> = { ast_pct: "75%", tov_pct: "25%" };

export const MEASURE: Partial<Record<ExplainStatKey, MeasureDef>> = {
  usg: { name: "Usage rate", short: "Usage rate", fmt: (v) => `${v.toFixed(1)}%` },
  pts100: { name: "Points per 100 possessions", short: "Pts/100 poss.", fmt: (v) => v.toFixed(1) },
  ts: { name: "True shooting", short: "True shooting", fmt: (v) => `${(v * 100).toFixed(1)}%` },
  ast_pct: { name: "Assist rate", short: "Assist rate", fmt: (v) => `${v.toFixed(1)}%` },
  tov_pct: { name: "Turnover rate (lower is better)", short: "Turnovers (lower = better)", fmt: (v) => `${v.toFixed(1)}%`, lowerBetter: true },
  trb_pct: { name: "Rebound rate", short: "Rebound rate", fmt: (v) => `${v.toFixed(1)}%` },
  stl_pct: { name: "Steal rate", short: "Steal rate", fmt: (v) => `${v.toFixed(1)}%` },
  blk_pct: { name: "Block rate", short: "Block rate", fmt: (v) => `${v.toFixed(1)}%` },
  rim: { name: "Shots within 3 feet", short: "Shots within 3 ft", fmt: (v) => nonzeroPct(v) },
  ftr: { name: "Free-throw attempts per 10 shots", short: "FTA per 10 shots", fmt: (v) => (v * 10).toFixed(1) },
  three: { name: "Shots from three", short: "Shots from three", fmt: (v) => nonzeroPct(v) },
  dist: { name: "Average shot distance", short: "Avg. shot distance", fmt: (v) => `${v.toFixed(1)} ft` },
};

/** "Top quarter" = ranked in the best 25% of the season's eligible players: the site's verified line for calling a
 *  single measurement a standout. */
export const STANDOUT_SHARE = 0.25;

export interface Compared {
  key: ExplainStatKey;
  name: string;
  short: string;
  value: string;
  /** The eligible-player average, formatted like the value; null if not computable. */
  avg: string | null;
  /** "2nd", "T-37th"; null when he isn't ranked (outside the eligible group). */
  rank: string | null;
  /** Screen-reader rank: "2nd of 377", "tied 37th of 377 (fewest)". */
  rankLong: string | null;
  /** His value is better than the eligible-player average in the measure's own direction (higher, or fewer turnovers). */
  aboveAvg: boolean | null;
  /** In the top quarter of eligible players for this measure (only for eligible players). */
  standout: boolean;
  lowerBetter: boolean;
}

const ordinalWord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

export function compare(key: ExplainStatKey, stat: ExplainStat | undefined, avg: number | undefined): Compared | null {
  const m = MEASURE[key];
  if (!m || !stat) return null;
  const [v, rank, of, tied] = stat;
  const lower = !!m.lowerBetter;
  const ranked = rank != null && of != null;
  return {
    key,
    name: m.name,
    short: m.short,
    value: m.fmt(v),
    avg: avg == null ? null : m.fmt(avg),
    rank: ranked ? `${tied ? "T-" : ""}${ordinalWord(rank)}` : null,
    rankLong: ranked ? `${tied ? "tied " : ""}${ordinalWord(rank)} of ${of}${lower ? " (fewest first)" : ""}` : null,
    aboveAvg: avg == null ? null : lower ? v < avg : v > avg,
    standout: ranked && rank / of <= STANDOUT_SHARE,
    lowerBetter: lower,
  };
}
