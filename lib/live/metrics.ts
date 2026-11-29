/**
 * Current-season metric definitions. Rates over several games are always computed from SUMMED counts
 * (total points over total shooting chances), never by averaging per-game percentages. A zero denominator
 * or a missing count gives null, which the interface shows as "—" ("not available"), never as 0.
 *
 * True shooting uses the standard 0.44 free-throw weight: TS% = PTS / (2 × (FGA + 0.44 × FTA)).
 * eFG% = (FGM + 0.5 × 3PM) / FGA. 3PA rate = 3PA / FGA. FTA rate = FTA / FGA.
 * These are COURT DNA's current-season definitions; they are not the historical model's inputs
 * (Basketball-Reference's TS% and FTr) and are never mixed into the historical similarity score.
 */
import type { BoxCounts } from "./types";

export type MetricKey = "pts" | "reb" | "ast" | "min" | "tov" | "stl" | "blk" | "fg3a" | "fg_pct" | "efg_pct" | "ts_pct" | "fg3a_rate" | "fta_rate";

export interface MetricDef {
  key: MetricKey;
  label: string;
  short: string;
  /** perGame: a counting stat averaged over appearances; rate: a ratio of summed counts. */
  kind: "perGame" | "rate";
  group: "Scoring" | "Efficiency" | "Playmaking" | "Minutes" | "Rebounding" | "Shot selection" | "Defense";
  /** Plain-language definition shown next to the chart. */
  definition: string;
  /** Format a value of this metric for display. */
  digits: number;
  percent: boolean;
}

export const METRICS: readonly MetricDef[] = [
  { key: "pts", label: "Points", short: "PTS", kind: "perGame", group: "Scoring", definition: "Points per game.", digits: 1, percent: false },
  { key: "ts_pct", label: "True shooting", short: "TS%", kind: "rate", group: "Efficiency", definition: "Points per shooting chance: PTS ÷ (2 × (FGA + 0.44 × FTA)), from summed totals.", digits: 1, percent: true },
  { key: "efg_pct", label: "Effective FG%", short: "eFG%", kind: "rate", group: "Efficiency", definition: "Field-goal % with threes worth 1.5 makes: (FGM + 0.5 × 3PM) ÷ FGA, from summed totals.", digits: 1, percent: true },
  { key: "fg_pct", label: "Field-goal %", short: "FG%", kind: "rate", group: "Efficiency", definition: "Made field goals ÷ attempts, from summed totals.", digits: 1, percent: true },
  { key: "ast", label: "Assists", short: "AST", kind: "perGame", group: "Playmaking", definition: "Assists per game.", digits: 1, percent: false },
  { key: "tov", label: "Turnovers", short: "TOV", kind: "perGame", group: "Playmaking", definition: "Turnovers per game.", digits: 1, percent: false },
  { key: "reb", label: "Rebounds", short: "REB", kind: "perGame", group: "Rebounding", definition: "Total rebounds per game.", digits: 1, percent: false },
  { key: "min", label: "Minutes", short: "MIN", kind: "perGame", group: "Minutes", definition: "Minutes per game, as the box score reports them.", digits: 1, percent: false },
  { key: "fg3a", label: "3-point attempts", short: "3PA", kind: "perGame", group: "Shot selection", definition: "Three-point attempts per game.", digits: 1, percent: false },
  { key: "fg3a_rate", label: "3-point attempt rate", short: "3PA rate", kind: "rate", group: "Shot selection", definition: "Share of field-goal attempts that were threes: 3PA ÷ FGA, from summed totals.", digits: 1, percent: true },
  { key: "fta_rate", label: "Free-throw rate", short: "FTA rate", kind: "rate", group: "Shot selection", definition: "Free-throw attempts per field-goal attempt: FTA ÷ FGA, from summed totals.", digits: 1, percent: true },
  { key: "stl", label: "Steals", short: "STL", kind: "perGame", group: "Defense", definition: "Steals per game.", digits: 1, percent: false },
  { key: "blk", label: "Blocks", short: "BLK", kind: "perGame", group: "Defense", definition: "Blocks per game.", digits: 1, percent: false },
];

export const METRIC_BY_KEY: Record<MetricKey, MetricDef> = Object.fromEntries(METRICS.map((m) => [m.key, m])) as Record<MetricKey, MetricDef>;

export function isMetricKey(v: string | null | undefined): v is MetricKey {
  return !!v && v in METRIC_BY_KEY;
}

type Counts = Pick<BoxCounts, "pts" | "fgm" | "fga" | "fg3m" | "fg3a" | "fta">;

function sum(lines: readonly BoxCounts[], k: keyof BoxCounts): number | null {
  let s = 0;
  for (const l of lines) {
    const v = l[k];
    if (v == null) return null; // one missing count makes the window total unknown, not smaller
    s += v;
  }
  return s;
}

function ratio(num: number | null, den: number | null): number | null {
  if (num == null || den == null || den === 0) return null;
  return num / den;
}

/** Rate metrics from summed counts. */
export function rateFromTotals(key: MetricKey, t: Counts): number | null {
  switch (key) {
    case "fg_pct": return ratio(t.fgm, t.fga);
    case "efg_pct": return t.fgm == null || t.fg3m == null ? null : ratio(t.fgm + 0.5 * t.fg3m, t.fga);
    case "ts_pct": return t.pts == null || t.fga == null || t.fta == null ? null : ratio(t.pts, 2 * (t.fga + 0.44 * t.fta));
    case "fg3a_rate": return ratio(t.fg3a, t.fga);
    case "fta_rate": return ratio(t.fta, t.fga);
    default: return null;
  }
}

/** A metric over a set of appearances: averages of counts, or a rate of summed counts. Null when not computable. */
export function metricOver(key: MetricKey, lines: readonly BoxCounts[]): number | null {
  if (lines.length === 0) return null;
  const def = METRIC_BY_KEY[key];
  if (def.kind === "perGame") {
    const total = sum(lines, key as keyof BoxCounts);
    return total == null ? null : total / lines.length;
  }
  return rateFromTotals(key, {
    pts: sum(lines, "pts"),
    fgm: sum(lines, "fgm"),
    fga: sum(lines, "fga"),
    fg3m: sum(lines, "fg3m"),
    fg3a: sum(lines, "fg3a"),
    fta: sum(lines, "fta"),
  });
}

/** The value for one game (a rate with no attempts that game is null, shown as a gap). */
export function metricForGame(key: MetricKey, line: BoxCounts): number | null {
  return metricOver(key, [line]);
}

export function formatMetric(key: MetricKey, value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const def = METRIC_BY_KEY[key];
  return def.percent ? `${(value * 100).toFixed(def.digits)}%` : value.toFixed(def.digits);
}

/** Signed difference for display: "+3.2", "−1.5" (true minus sign), "+4.1 pts" for percentages as points. */
export function formatDelta(key: MetricKey, delta: number | null): string {
  if (delta == null || !Number.isFinite(delta)) return "—";
  const def = METRIC_BY_KEY[key];
  const v = def.percent ? delta * 100 : delta;
  const abs = Math.abs(v).toFixed(def.digits);
  const sign = v > 0 ? "+" : v < 0 ? "−" : "±";
  return def.percent ? `${sign}${abs} pts` : `${sign}${abs}`;
}
