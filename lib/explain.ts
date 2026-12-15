/**
 * Deterministic "where they match / where they separate" explanations.
 *
 * No LLM, no free text generation at runtime. Every sentence below is a
 * fixed template selected by which feature has the smallest (most similar)
 * or largest (most different) weighted gap between two standardized
 * vectors, per lib/similarity.ts featureDiffs(). The magnitude of the
 * underlying numeric difference is never invented -- only reworded into
 * plain language from a fixed lookup table.
 */
import { featureDiffs, type FeatureVector } from "./similarity";
import { surname } from "@/lib/names";

interface Templates {
  similar: string;
  aHigher: (a: string, b: string) => string;
  bHigher: (a: string, b: string) => string;
}

const FEATURE_TEMPLATES: Record<string, Templates> = {
  pts_per_100_poss: {
    similar: "Similar scoring rate (points per 100 possessions)",
    aHigher: (a, b) => `${a} scores at a notably higher rate per 100 possessions than ${b}`,
    bHigher: (a, b) => `${b} scores at a notably higher rate per 100 possessions than ${a}`,
  },
  usg_percent: {
    similar: "Similar share of the team’s plays",
    aHigher: (a, b) => `${a} carries a considerably larger share of the offense than ${b}`,
    bHigher: (a, b) => `${b} carries a considerably larger share of the offense than ${a}`,
  },
  ts_percent: {
    similar: "Similar shooting efficiency (true shooting %)",
    aHigher: (a, b) => `${a} scores considerably more efficiently (true shooting %) than ${b}`,
    bHigher: (a, b) => `${b} scores considerably more efficiently (true shooting %) than ${a}`,
  },
  f_tr: {
    similar: "Similar trips to the free-throw line",
    aHigher: (a, b) => `${a} draws free throws at a considerably higher rate than ${b}`,
    bHigher: (a, b) => `${b} draws free throws at a considerably higher rate than ${a}`,
  },
  avg_dist_fga: {
    similar: "Similar average shot distance",
    aHigher: (a, b) => `${a} shoots from considerably farther out, on average, than ${b}`,
    bHigher: (a, b) => `${b} shoots from considerably farther out, on average, than ${a}`,
  },
  percent_fga_from_x0_3_range: {
    similar: "Similar number of shots at the rim",
    aHigher: (a, b) => `${a} attacks the rim considerably more often than ${b}`,
    bHigher: (a, b) => `${b} attacks the rim considerably more often than ${a}`,
  },
  percent_fga_from_x3p_range: {
    similar: "Similar share of shots from three",
    aHigher: (a, b) => `${a} takes considerably more of their shots from three-point range than ${b}`,
    bHigher: (a, b) => `${b} takes considerably more of their shots from three-point range than ${a}`,
  },
  ast_percent: {
    similar: "Similar playmaking",
    aHigher: (a, b) => `${a} creates considerably more for teammates than ${b}`,
    bHigher: (a, b) => `${b} creates considerably more for teammates than ${a}`,
  },
  tov_percent: {
    similar: "Similar turnover rate",
    aHigher: (a, b) => `${a} turns the ball over considerably more often than ${b}`,
    bHigher: (a, b) => `${b} turns the ball over considerably more often than ${a}`,
  },
  trb_percent: {
    similar: "Similar rebounding",
    aHigher: (a, b) => `${a} rebounds at a considerably higher rate than ${b}`,
    bHigher: (a, b) => `${b} rebounds at a considerably higher rate than ${a}`,
  },
  stl_percent: {
    similar: "Similar steal rate",
    aHigher: (a, b) => `${a} generates considerably more steals than ${b}`,
    bHigher: (a, b) => `${b} generates considerably more steals than ${a}`,
  },
  blk_percent: {
    similar: "Similar shot blocking",
    aHigher: (a, b) => `${a} blocks considerably more shots than ${b}`,
    bHigher: (a, b) => `${b} blocks considerably more shots than ${a}`,
  },
};

// A weighted-diff below this is treated as "similar"; above this "separate".
// Chosen relative to typical standardized-feature gaps (roughly the median
// weighted gap across the qualified pool) -- documented in
// docs/methodology.md "Explain the match".
const SIMILAR_THRESHOLD = 0.08;

export interface MatchExplanation {
  similarities: string[];
  differences: string[];
}

export function explainMatch(nameA: string, vecA: FeatureVector, nameB: string, vecB: FeatureVector): MatchExplanation {
  const diffs = featureDiffs(vecA, vecB);
  const similarities: string[] = [];
  const differences: string[] = [];

  // Smallest gaps = most similar; take from the END of the sorted (desc) list
  const ascending = [...diffs].reverse();
  for (const d of ascending) {
    if (similarities.length >= 3) break;
    const t = FEATURE_TEMPLATES[d.feature];
    if (t && d.absWeightedDiff <= SIMILAR_THRESHOLD) similarities.push(t.similar);
  }
  // fallback: if nothing cleared the threshold, still show the closest 2
  if (similarities.length === 0) {
    for (const d of ascending.slice(0, 2)) {
      const t = FEATURE_TEMPLATES[d.feature];
      if (t) similarities.push(t.similar);
    }
  }

  // Largest gaps = most different; take from the START of the sorted (desc) list
  for (const d of diffs) {
    if (differences.length >= 3) break;
    const t = FEATURE_TEMPLATES[d.feature];
    if (!t) continue;
    differences.push(d.diff > 0 ? t.aHigher(nameA, nameB) : t.bHigher(nameA, nameB));
  }

  return { similarities, differences };
}

/**
 * Short names for comparison sentences, so a line reads "LeBron rebounds more…" rather than repeating two full
 * names. First names; last names when the first names match; the season label when it is the same player.
 */
export function shortNames(a: string, b: string, aSeason?: string, bSeason?: string): [string, string] {
  const parts = (n: string) => n.trim().split(/\s+/).filter((p) => !/^(jr\.?|sr\.?|ii|iii|iv)$/i.test(p));
  const pa = parts(a);
  const pb = parts(b);
  if (a === b) return [`${pa[0]} (${aSeason ?? "A"})`, `${pb[0]} (${bSeason ?? "B"})`];
  if (pa[0] && pb[0] && pa[0].toLowerCase() !== pb[0].toLowerCase()) return [pa[0], pb[0]];
  const la = surname(a);
  const lb = surname(b);
  return la.toLowerCase() !== lb.toLowerCase() ? [la, lb] : [a, b];
}
