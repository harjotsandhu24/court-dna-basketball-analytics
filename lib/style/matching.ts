/**
 * Current-season player vs the historical pool, using the original engine (lib/similarity.ts) unchanged.
 * Only the candidate filter is new: the season windows are measured from the current season, and only
 * seasons before it are candidates (the historical database ends with the season before).
 */
import { FEATURE_LABELS, FEATURE_WEIGHTS, SEASON_MIN, SIMILARITY_FEATURES } from "../config";
import { findClosestMatches, similarityIndex, type FeatureVector, type MatchResult, type SimilarityPoolEntry } from "../similarity";

export type HistoryWindow = "all" | "2000" | "10" | "5";
export const HISTORY_WINDOWS: readonly { id: HistoryWindow; label: string }[] = [
  { id: "all", label: "All seasons" },
  { id: "2000", label: "2000 on" },
  { id: "10", label: "±10 years" },
  { id: "5", label: "±5 years" },
];

/** Inclusive season range a window covers for a current season; the pool ends with the season before. */
export function historyWindowBounds(window: HistoryWindow, season: number, poolMin: number): [number, number] {
  const last = season - 1;
  if (window === "all") return [poolMin, last];
  if (window === "2000") return [Math.max(poolMin, 2000), last];
  return [Math.max(poolMin, season - Number(window)), last];
}

export interface CurrentQuery {
  /** NBA person id; never equal to a historical (Basketball-Reference) id. */
  nbaId: string;
  name: string;
  season: number;
  vector: FeatureVector;
  /** The player's historical COURT DNA id, when the identity check links one; their own past seasons are
   *  excluded by default, as the original engine does for any query. */
  historicalId: string | null;
}

export function currentMatches(query: CurrentQuery, pool: readonly SimilarityPoolEntry[], window: HistoryWindow, opts: { includeOwnSeasons?: boolean; topN?: number } = {}): MatchResult[] {
  const poolMin = pool.reduce((m, e) => Math.min(m, e.season), Infinity);
  const [lo, hi] = historyWindowBounds(window, query.season, Number.isFinite(poolMin) ? poolMin : SEASON_MIN);
  const candidates = pool.filter((e) => e.season >= lo && e.season <= hi);
  const q: SimilarityPoolEntry = { player_id: query.historicalId ?? `nba:${query.nbaId}`, player: query.name, season: query.season, season_label: "", pos_group: "", archetype: "", vector: query.vector };
  return findClosestMatches(q, candidates, { seasonMode: "all", includeOtherSeasonsOfSamePlayer: !!opts.includeOwnSeasons, excludePlayerId: q.player_id }, opts.topN ?? 8);
}

export interface ProfileShift {
  feature: string;
  label: string;
  /** Change in the standardized value (later minus earlier). */
  dz: number;
}

/** The features whose season-relative standing moved most between two snapshots, weighted as Style Match weighs them. */
export function profileShifts(earlier: FeatureVector, later: FeatureVector, n = 3): ProfileShift[] {
  const out: (ProfileShift & { w: number })[] = [];
  for (const f of SIMILARITY_FEATURES) {
    const a = earlier[f];
    const b = later[f];
    if (a == null || b == null) continue;
    out.push({ feature: f, label: FEATURE_LABELS[f] ?? f, dz: b - a, w: Math.abs(b - a) * FEATURE_WEIGHTS[f] });
  }
  return out
    .sort((x, y) => y.w - x.w)
    .slice(0, n)
    .map(({ feature, label, dz }) => ({ feature, label, dz }));
}

/**
 * Among the later snapshot's matches, the historical season whose score rose most since the earlier snapshot.
 * Both scores are computed exactly (no reliance on the earlier top-N list).
 */
export function closerNow(earlier: FeatureVector, later: FeatureVector, matches: readonly MatchResult[]): { match: MatchResult; before: number; delta: number } | null {
  let best: { match: MatchResult; before: number; delta: number } | null = null;
  for (const m of matches) {
    const before = similarityIndex(earlier, m.vector);
    const delta = similarityIndex(later, m.vector) - before;
    if (delta > 0.05 && (!best || delta > best.delta)) best = { match: m, before, delta };
  }
  return best;
}
