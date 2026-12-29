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
import scoringBig from "./scoringBigSeasons.json";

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
  /** The name shown for seasons this rule assigns, when it differs from the stored label (display only). */
  display?: string;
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
  // The scoring-based Big fallback. The pipeline stores it as "Interior Scorer"; it is shown as "Scoring Big" because it
  // has no rim-pressure condition (independent audit, Dec 14: 646 seasons, 602 eligible, e.g. Tobias Harris 2025-26).
  { archetype: "Interior Scorer", display: "Scoring Big", groups: ["Big"], conds: [mid("Scoring")], plain: "A big with an above-middle scoring role who doesn't reach the Interior Scorer's rim-pressure line (75th percentile)." },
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
  /** The name shown for this season: the matching rule's display name, else the stored label. */
  display: string;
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
    return { archetype: stored, display: stored, reproduced: false, rule: null, plain: "Some of this season’s Playing Style numbers are missing, so the rule behind the label can’t be shown.", evidence: [], nearMisses: [] };
  }
  const t = traits as T;
  const nearMisses: ArchetypeExplanation["nearMisses"] = [];
  for (const rule of ARCHETYPE_RULES) {
    if (rule.groups && !rule.groups.includes(posGroup as "Guard")) continue;
    const results = rule.conds.map((c) => describe(t, c));
    const failed = results.filter((r) => !r.met);
    if (!failed.length) {
      const display = rule.display ?? stored;
      // A near miss is any earlier role he didn't reach, named as shown: for a Scoring Big that includes Interior
      // Scorer (same stored label, but he missed its rim-pressure line).
      return { archetype: stored, display, reproduced: rule.archetype === stored, rule, plain: rule.plain, evidence: results, nearMisses: dedupe(nearMisses.filter((m) => m.archetype !== display)) };
    }
    if (failed.length === 1) nearMisses.push({ archetype: rule.display ?? rule.archetype, missed: failed[0] });
  }
  const fallback = `Balanced ${posGroup}`;
  return {
    archetype: stored,
    display: stored,
    reproduced: fallback === stored,
    rule: null,
    plain: `No specialist rule fits: his percentiles don’t combine into one of the defined roles, so he’s a balanced ${posGroup.toLowerCase()}.`,
    evidence: [],
    nearMisses: dedupe(nearMisses.filter((m) => m.archetype !== stored)),
  };
}

function dedupe(xs: ArchetypeExplanation["nearMisses"]) {
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(x.archetype) ? false : (seen.add(x.archetype), true))).slice(0, 2);
}

export const SCORING_BIG = "Scoring Big";
const SCORING_BIG_KEYS = new Set<string>(scoringBig.keys);

/**
 * The archetype name to show for a season (display only; the stored label, rules and data are unchanged). Seasons the
 * rules assign through the scoring-based Big fallback are shown as "Scoring Big"; every other label as stored. With
 * the season's percentiles the rules are replayed; without them (map and similarity pool) the derived list is used.
 */
export function displayArchetype(r: { player_id: string; season: number; archetype: string; traits?: Record<string, number | null | undefined>; pos_group?: string }): string {
  if (r.archetype !== "Interior Scorer") return r.archetype;
  if (r.traits && r.pos_group) {
    const ex = explainArchetype(r.traits, r.pos_group, r.archetype);
    if (ex.reproduced) return ex.display;
  }
  return SCORING_BIG_KEYS.has(`${r.player_id}_${r.season}`) ? SCORING_BIG : r.archetype;
}

/** Face-off band on phones (owner, Dec 16): "Both Primary Creators" when the two archetypes match. When they differ
 * nothing is merged; each player's own archetype already sits under his name. */
export function sharedArchetypeLine(a: Parameters<typeof displayArchetype>[0], b: Parameters<typeof displayArchetype>[0]): string | null {
  const x = displayArchetype(a), y = displayArchetype(b);
  return x === y ? `Both ${x}s` : null;
}
