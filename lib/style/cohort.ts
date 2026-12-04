/**
 * Season-relative standardization, ported line for line from analysis/step3_features_traits.py:
 *
 *   qualified = MP >= 500 and G >= 20 (GALAXY_MIN_MINUTES, GALAXY_MIN_GAMES)
 *   for each feature, over the season's qualified players only:
 *     lo, hi  = 1st and 99th percentiles (pandas Series.quantile, linear interpolation)
 *     mean    = mean of the values clipped to [lo, hi]
 *     std     = population standard deviation (ddof = 0) of the clipped values
 *   z = (clip(x, lo, hi) - mean) / std, for every player (non-qualified players are standardized against the
 *   qualified reference but never influence it).
 *
 * step3's hard stops are kept: a qualified player with a missing feature, fewer than 5 qualified values, or a
 * zero-variance feature stops the whole cohort. Nothing is imputed.
 */
import { GALAXY_MIN_GAMES, GALAXY_MIN_MINUTES, SIMILARITY_FEATURES, WINSOR_LOWER_PCTILE, WINSOR_UPPER_PCTILE } from "../config";
import type { Feature } from "./features";

export interface CohortMember {
  id: string;
  games: number;
  minutes: number;
  features: Readonly<Record<string, number | null | undefined>>;
}

export interface FeatureReference {
  lo: number;
  hi: number;
  mean: number;
  std: number;
  n: number;
}

export type CohortResult =
  | { ok: true; qualified: string[]; reference: Record<Feature, FeatureReference>; z: Map<string, Record<Feature, number>> }
  | { ok: false; qualified: string[]; reason: string };

export function isQualified(games: number, minutes: number): boolean {
  return minutes >= GALAXY_MIN_MINUTES && games >= GALAXY_MIN_GAMES;
}

/** pandas Series.quantile(q) with the default linear interpolation, on an ascending array. */
export function quantileLinear(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const clip = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function standardize(members: readonly CohortMember[]): CohortResult {
  const qualified = members.filter((m) => isQualified(m.games, m.minutes));
  const ids = qualified.map((m) => m.id);
  const reference = {} as Record<Feature, FeatureReference>;
  for (const f of SIMILARITY_FEATURES as readonly Feature[]) {
    const vals: number[] = [];
    for (const m of qualified) {
      const v = m.features[f];
      if (typeof v !== "number" || !Number.isFinite(v)) return { ok: false, qualified: ids, reason: `Qualified player ${m.id} has no value for ${f}.` };
      vals.push(v);
    }
    if (vals.length < 5) return { ok: false, qualified: ids, reason: `Only ${vals.length} qualified players for ${f}.` };
    const sorted = [...vals].sort((a, b) => a - b);
    const lo = quantileLinear(sorted, WINSOR_LOWER_PCTILE);
    const hi = quantileLinear(sorted, WINSOR_UPPER_PCTILE);
    const clipped = vals.map((v) => clip(v, lo, hi));
    const mean = clipped.reduce((a, b) => a + b, 0) / clipped.length;
    const std = Math.sqrt(clipped.reduce((a, b) => a + (b - mean) * (b - mean), 0) / clipped.length);
    if (!(std > 1e-9)) return { ok: false, qualified: ids, reason: `Zero variance for ${f}.` };
    reference[f] = { lo, hi, mean, std, n: vals.length };
  }
  const z = new Map<string, Record<Feature, number>>();
  for (const m of members) {
    const v = {} as Record<Feature, number>;
    let complete = true;
    for (const f of SIMILARITY_FEATURES as readonly Feature[]) {
      const x = m.features[f];
      if (typeof x !== "number" || !Number.isFinite(x)) {
        complete = false;
        break;
      }
      const r = reference[f];
      v[f] = (clip(x, r.lo, r.hi) - r.mean) / r.std;
    }
    if (complete) z.set(m.id, v);
  }
  return { ok: true, qualified: ids, reference, z };
}
