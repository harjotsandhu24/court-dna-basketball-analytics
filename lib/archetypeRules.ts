/**
 * Why a season got its archetype: the deterministic rules of analysis/step4_archetypes.py, replayed on the stored
 * percentiles so the explanation is the rule that actually produced the label (owner, Phase 2 review).
 *
 * The pipeline checks these rules in order against the season's seven Playing Style percentiles and a position group
 * (Guard: PG/SG, Big: C/PF, Wing: everything else); the first rule that matches wins, and "Balanced <group>" applies
 * when none does. Thresholds: high = 75th percentile, mid = 55th (analysis/config.py ARCHETYPE_HIGH / ARCHETYPE_MID).
 * Nothing here assigns an archetype: the stored label is always shown, and `explainArchetype` reports whether replaying
 * the rules reaches the same label (tests check every season on record).
 */
import type { TraitDimension } from "./config";
import { DIMENSION_DISPLAY_LABEL } from "./courtPrint";

export const ARCHETYPE_HIGH = 75;
export const ARCHETYPE_MID = 55;

type T = Record<TraitDimension, number>;
type Cond = { dim: TraitDimension; op: ">=" | "<"; at: number };
export interface ArchetypeRule {
  archetype: string;
  /** The position group the rule is limited to, if any. */
  groups?: ("Guard" | "Wing" | "Big")[];
  conds: Cond[];
  /** One plain sentence: what the rule describes, in basketball terms. */
  plain: string;
}

const hi = (dim: TraitDimension): Cond => ({ dim, op: ">=", at: ARCHETYPE_HIGH });
const mid = (dim: TraitDimension): Cond => ({ dim, op: ">=", at: ARCHETYPE_MID });
const belowMid = (dim: TraitDimension): Cond => ({ dim, op: "<", at: ARCHETYPE_MID });
const belowHi = (dim: TraitDimension): Cond => ({ dim, op: "<", at: ARCHETYPE_HIGH });

/** In the pipeline's order. */
export const ARCHETYPE_RULES: ArchetypeRule[] = [
  { archetype: "Defensive Anchor", groups: ["Big"], conds: [hi("Defensive Activity"), hi("Rebounding"), belowMid("Scoring")], plain: "A big who protects the rim and controls the glass without being a featured scorer." },
  { archetype: "Glass-Cleaning Big", groups: ["Big"], conds: [hi("Rebounding"), belowMid("Scoring")], plain: "A big whose biggest job is rebounding, with a smaller scoring role." },
  { archetype: "Stretch Big", groups: ["Big"], conds: [hi("Perimeter Profile")], plain: "A big who takes a large share of his shots from three." },
  { archetype: "Interior Scorer", groups: ["Big"], conds: [hi("Rim Pressure"), mid("Scoring")], plain: "A big who scores a lot of his points at the rim and the line." },
  { archetype: "Primary Creator", conds: [hi("Playmaking"), hi("Scoring")], plain: "He both carries the scoring and sets up teammates: the offense runs through him." },
  { archetype: "Perimeter Shot Creator", groups: ["Guard", "Wing"], conds: [hi("Perimeter Profile"), mid("Scoring")], plain: "A perimeter player who scores a lot and takes many of his shots from three." },
  { archetype: "Two-Way Scorer", conds: [hi("Scoring"), mid("Defensive Activity")], plain: "A high-volume scorer who also piles up steals and blocks." },
  { archetype: "3-and-D Wing", groups: ["Wing"], conds: [mid("Perimeter Profile"), hi("Defensive Activity"), belowHi("Scoring")], plain: "A wing who spaces the floor from three and is very active on defense, without a big scoring role." },
  { archetype: "Connector", conds: [mid("Playmaking"), belowMid("Scoring"), mid("Defensive Activity")], plain: "He moves the ball and defends without needing shots: he links the lineup together." },
  { archetype: "Interior Scorer", groups: ["Big"], conds: [mid("Scoring")], plain: "A big with an above-middle scoring role." },
];

const holds = (t: T, c: Cond) => (c.op === ">=" ? t[c.dim] >= c.at : t[c.dim] < c.at);

export interface CondResult {
  dim: TraitDimension;
  label: string;
  value: number;
  /** "75th or higher", "below the 55th"... */
  need: string;
  met: boolean;
}

export interface ArchetypeExplanation {
  archetype: string;
  /** True when replaying the rules on the stored percentiles gives the stored label. */
  reproduced: boolean;
  /** The rule that matched (null for the fallback). */
  rule: ArchetypeRule | null;
  plain: string;
  /** The conditions of the matching rule with this season's values. */
  evidence: CondResult[];
  /** Earlier rules that came close (all but one condition met), most useful for "why not X". */
  nearMisses: { archetype: string; missed: CondResult }[];
}

/** The value as shown next to a threshold: whole numbers, unless rounding would put it on the wrong side (74.6 → "74.6", not "75"). */
export function shownAgainst(v: number, at: number): number {
  const r = Math.round(v);
  return r >= at === v >= at ? r : Math.round(v * 10) / 10;
}

function describe(t: T, c: Cond): CondResult {
  const need = c.op === ">=" ? `${c.at}th or higher` : `below the ${c.at}th`;
  return { dim: c.dim, label: DIMENSION_DISPLAY_LABEL[c.dim], value: shownAgainst(t[c.dim], c.at), need, met: holds(t, c) };
}

/** Replays the rules for one season. `posGroup` is the record's stored group (Guard / Wing / Big). */
export function explainArchetype(traits: Record<string, number | null | undefined>, posGroup: string, stored: string): ArchetypeExplanation {
  const complete = Object.values(DIMENSION_DISPLAY_LABEL).length && (Object.keys(DIMENSION_DISPLAY_LABEL) as TraitDimension[]).every((d) => traits[d] != null && Number.isFinite(traits[d]));
  if (!complete) {
    return { archetype: stored, reproduced: false, rule: null, plain: "Some of this season’s Playing Style numbers are missing, so the rule behind the label can’t be shown.", evidence: [], nearMisses: [] };
  }
  const t = traits as T;
  const nearMisses: ArchetypeExplanation["nearMisses"] = [];
  for (const rule of ARCHETYPE_RULES) {
    if (rule.groups && !rule.groups.includes(posGroup as "Guard")) continue;
    const results = rule.conds.map((c) => describe(t, c));
    const failed = results.filter((r) => !r.met);
    if (!failed.length) {
      return { archetype: stored, reproduced: rule.archetype === stored, rule, plain: rule.plain, evidence: results, nearMisses: dedupe(nearMisses) };
    }
    if (failed.length === 1 && rule.archetype !== stored) nearMisses.push({ archetype: rule.archetype, missed: failed[0] });
  }
  const fallback = `Balanced ${posGroup}`;
  return {
    archetype: stored,
    reproduced: fallback === stored,
    rule: null,
    plain: `No specialist rule fits: his percentiles don’t combine into one of the defined roles, so he’s a balanced ${posGroup.toLowerCase()}.`,
    evidence: [],
    nearMisses: dedupe(nearMisses),
  };
}

function dedupe(xs: ArchetypeExplanation["nearMisses"]) {
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(x.archetype) ? false : (seen.add(x.archetype), true))).slice(0, 2);
}
