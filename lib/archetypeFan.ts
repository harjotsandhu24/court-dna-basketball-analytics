/**
 * Archetype explanations for ordinary fans, shared by every player-season (Phase 2 statistical-accuracy review, Dec 10).
 *
 *  1. A plain description of the role. It restates only the conditions of the rule the season met
 *     (lib/archetypeRules.ts replays analysis/step4_archetypes.py), so it holds for everyone with that archetype.
 *  2. One row per condition of that rule. Each row names what is measured and shows the measured inputs of that
 *     Playing Style rating -- the same numbers the rating is built from -- each with its rank among that season's
 *     eligible players (500+ minutes, 20+ games). A rank is always the rank of the metric printed beside it.
 *  3. Per-game box-score numbers appear only as labelled context ("Per game: …"), never as a rank or as proof.
 *  4. Percentiles, thresholds and the rule sit in "How this was decided".
 * No intensity words ("a lot", "almost anyone", "one of the biggest"): the ranks carry the comparison. Missing measures
 * are left out; players outside the eligible group are never ranked. Enforced over all 11,635 player-seasons by
 * tests/archetypeFan.test.ts. The archetype itself and the rules are unchanged.
 */
import { ARCHETYPE_RULES, explainArchetype, type ArchetypeExplanation } from "./archetypeRules";
import type { TraitDimension } from "./config";
import { fmt1 } from "./format";
import type { CareerExplain, ExplainStat, ExplainStatKey, PlayerSeasonRecord } from "./types";

/** One plain sentence per archetype, restating only what its rule requires. */
export const ARCHETYPE_LEAD: Record<string, string> = {
  "Defensive Anchor": "A big man who rebounds and gets steals and blocks, without a leading scoring role.",
  "Glass-Cleaning Big": "A big man whose main job is rebounding, without a leading scoring role.",
  "Stretch Big": "A big man who shoots from the outside.",
  "Interior Scorer": "A big man who scores and gets to the rim and the free-throw line.",
  "Primary Creator": "The offense runs through him: he scores and sets up teammates.",
  "Perimeter Shot Creator": "A scorer who shoots from the outside.",
  "Two-Way Scorer": "A scorer who also gets steals and blocks.",
  "3-and-D Wing": "A wing who shoots from the outside and gets steals and blocks, without a leading scoring role.",
  Connector: "He sets up teammates and gets steals and blocks, without a leading scoring role.",
};
export const INTERIOR_SECOND_RULE = "A big man with a real scoring role.";
export const balancedLead = (posGroup: string) => `An all-around ${posGroup.toLowerCase()}: no single part of his game fits a specialist role.`;

export function archetypeLead(archetype: string, posGroup: string, traits: Record<string, number | null | undefined>): string {
  if (archetype.startsWith("Balanced")) return balancedLead(posGroup);
  if (archetype === "Interior Scorer") {
    // The pipeline's second Interior Scorer rule needs only an above-middle scoring role.
    const e = explainArchetype(traits, posGroup, archetype);
    if (e.rule && e.rule.conds.length === 1) return INTERIOR_SECOND_RULE;
  }
  return ARCHETYPE_LEAD[archetype] ?? `${archetype}.`;
}

/** What each rating measures, in fan terms (row label). */
export const ROW_LABEL: Record<TraitDimension, string> = {
  Scoring: "Scoring role",
  Efficiency: "Shooting efficiency",
  Playmaking: "Playmaking",
  Rebounding: "Rebounding",
  "Defensive Activity": "Steals and blocks",
  "Rim Pressure": "Getting to the rim and the line",
  "Perimeter Profile": "Outside shooting",
};

/** The measured inputs of each rating (analysis/step3_features_traits.py), in display order. Turnover rate, the
 *  minor (25%) part of Playmaking, is described in the methodology rather than on the card. */
export const RATING_INPUTS: Record<TraitDimension, ExplainStatKey[]> = {
  Scoring: ["usg", "pts100"],
  Efficiency: ["ts"],
  Playmaking: ["ast_pct"],
  Rebounding: ["trb_pct"],
  "Defensive Activity": ["stl_pct", "blk_pct"],
  "Rim Pressure": ["rim", "ftr"],
  "Perimeter Profile": ["three", "dist"],
};

/** Name and formatting of each measured input. */
export const MEASURE: Partial<Record<ExplainStatKey, { name: string; fmt: (v: number) => string }>> = {
  usg: { name: "Usage rate", fmt: (v) => `${v.toFixed(1)}%` },
  pts100: { name: "Points per 100 possessions", fmt: (v) => v.toFixed(1) },
  ts: { name: "True shooting", fmt: (v) => `${(v * 100).toFixed(1)}%` },
  ast_pct: { name: "Assist rate", fmt: (v) => `${v.toFixed(1)}%` },
  trb_pct: { name: "Rebound rate", fmt: (v) => `${v.toFixed(1)}%` },
  stl_pct: { name: "Steal rate", fmt: (v) => `${v.toFixed(1)}%` },
  blk_pct: { name: "Block rate", fmt: (v) => `${v.toFixed(1)}%` },
  rim: { name: "Shots within 3 feet", fmt: (v) => `${Math.round(v * 100)}%` },
  ftr: { name: "Free-throw attempts per 10 shots", fmt: (v) => (v * 10).toFixed(1) },
  three: { name: "Shots from three", fmt: (v) => `${Math.round(v * 100)}%` },
  dist: { name: "Average shot distance", fmt: (v) => `${v.toFixed(1)} ft` },
};

const ordinalWord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
/** "5th of 377" / "tied 37th of 377"; null when he isn't in the eligible group. */
export function rankWords(s: ExplainStat | undefined): string | null {
  if (!s || s[1] == null || s[2] == null) return null;
  return `${s[3] ? "tied " : ""}${ordinalWord(s[1])} of ${s[2]}`;
}

type SeasonStats = Partial<Record<ExplainStatKey, ExplainStat>>;

export interface FanMeasure {
  key: ExplainStatKey;
  name: string;
  value: string;
  /** "5th of 377"; null when he isn't ranked (outside the eligible group). */
  rank: string | null;
}

export interface FanReason {
  dim: TraitDimension;
  label: string;
  measures: FanMeasure[];
  /** Labelled per-game context, never ranked. */
  context: string | null;
}

/** Labelled per-game context for a rating (box score only; it is not the rating's measure). */
export function perGameContext(rec: PlayerSeasonRecord, dim: TraitDimension, st: SeasonStats | null): string | null {
  const v = (k: ExplainStatKey) => st?.[k]?.[0];
  switch (dim) {
    case "Scoring": {
      const g = rec.g ?? 0;
      return v("pts") != null && g ? `Per game: ${fmt1(v("pts")!)} points in ${Math.round((rec.mp ?? 0) / g)} minutes` : null;
    }
    case "Playmaking": return v("ast") != null ? `Per game: ${fmt1(v("ast")!)} assists` : null;
    case "Rebounding": return v("trb") != null ? `Per game: ${fmt1(v("trb")!)} rebounds` : null;
    case "Defensive Activity": return v("stl") != null && v("blk") != null ? `Per game: ${fmt1(v("stl")!)} steals, ${fmt1(v("blk")!)} blocks` : null;
    default: return null;
  }
}

export function fanReason(rec: PlayerSeasonRecord, dim: TraitDimension, st: SeasonStats | null): FanReason {
  const measures: FanMeasure[] = [];
  for (const key of RATING_INPUTS[dim]) {
    const s = st?.[key];
    const m = MEASURE[key];
    if (!s || !m) continue;
    measures.push({ key, name: m.name, value: m.fmt(s[0]), rank: rankWords(s) });
  }
  return { dim, label: ROW_LABEL[dim], measures, context: perGameContext(rec, dim, st) };
}

export interface FanDetail {
  label: string;
  value: number;
  need: string;
  met: boolean;
}

export interface FanArchetype {
  archetype: string;
  lead: string;
  reasons: FanReason[];
  /** "Ranks are among the 377 eligible players of 2025-26 …" or why he isn't ranked; null without data. */
  rankNote: string | null;
  details: FanDetail[];
  balanced: { closest: string } | null;
  explanation: ArchetypeExplanation;
}

const eligible = (r: PlayerSeasonRecord) => (r.mp ?? 0) >= 500 && (r.g ?? 0) >= 20;

/** The archetype in fan terms for one season. `explain` is the player's career_explain file (null = no numbers). */
export function fanArchetype(rec: PlayerSeasonRecord, explain: CareerExplain | null): FanArchetype {
  const st = explain?.[String(rec.season)] ?? null;
  const ex = explainArchetype(rec.traits, rec.pos_group, rec.archetype);
  let dims: TraitDimension[];
  if (ex.rule) dims = ex.rule.conds.map((c) => c.dim);
  else {
    // A balanced season: his two highest ratings, only if they are above the middle (55th percentile).
    dims = (Object.keys(ROW_LABEL) as TraitDimension[])
      .filter((d) => rec.traits[d] != null && (rec.traits[d] as number) >= 55)
      .sort((a, b) => (rec.traits[b] as number) - (rec.traits[a] as number))
      .slice(0, 2);
  }
  const reasons = dims.map((d) => fanReason(rec, d, st));
  const of = Object.values(st ?? {}).find((s) => s?.[2] != null)?.[2];
  const rankNote = !st ? null
    : eligible(rec) && of ? `Ranks are among the ${of} eligible players of ${rec.season_label} (500+ minutes, 20+ games).`
    : `Not ranked: he played ${rec.g} games and ${Math.round(rec.mp ?? 0)} minutes in ${rec.season_label}, under the 500 minutes and 20 games needed.`;
  const details: FanDetail[] = ex.rule
    ? ex.evidence.map((c) => ({ label: c.label, value: c.value, need: c.need, met: c.met }))
    : ex.nearMisses.map((m) => ({ label: `${m.missed.label} (for ${m.archetype})`, value: m.missed.value, need: m.missed.need, met: false }));
  const near = !ex.rule && ex.reproduced ? ex.nearMisses[0] : undefined;
  return {
    archetype: rec.archetype,
    lead: archetypeLead(rec.archetype, rec.pos_group, rec.traits),
    reasons,
    rankNote,
    details,
    balanced: near ? { closest: near.archetype } : null,
    explanation: ex,
  };
}

const PLAIN_DIM: Record<TraitDimension, string> = {
  Scoring: "scoring role",
  Efficiency: "shooting efficiency",
  Playmaking: "playmaking",
  Rebounding: "rebounding",
  "Defensive Activity": "steals and blocks",
  "Rim Pressure": "trips to the rim and the free-throw line",
  "Perimeter Profile": "outside shooting",
};

/** How the role relates to his previous season on record, in plain words (threshold crossings only). */
export function fanContext(prev: PlayerSeasonRecord | null, cur: PlayerSeasonRecord): { same: boolean; text: string } | null {
  if (!prev) return null;
  if (prev.archetype === cur.archetype) return { same: true, text: `Same role as in ${prev.season_label}.` };
  const why: string[] = [];
  if (prev.pos_group !== cur.pos_group) {
    why.push(`he was listed as a ${cur.pos_group.toLowerCase()} this season (a ${prev.pos_group.toLowerCase()} in ${prev.season_label}), so different roles apply`);
  } else {
    const now = explainArchetype(cur.traits, cur.pos_group, cur.archetype);
    const crossed = (now.rule?.conds ?? []).filter((c) => {
      const was = prev.traits[c.dim];
      return was != null && (c.op === ">=" ? was < c.at : was >= c.at);
    });
    for (const c of crossed) why.push(`his ${PLAIN_DIM[c.dim]} ${c.op === ">=" ? "grew" : "shrank"} enough to fit ${cur.archetype}`);
    if (!crossed.length) {
      const old = ARCHETYPE_RULES.find((r) => r.archetype === prev.archetype && (!r.groups || r.groups.includes(cur.pos_group as "Guard")));
      const fell = (old?.conds ?? []).filter((c) => { const v = cur.traits[c.dim]; return v != null && (c.op === ">=" ? v < c.at : v >= c.at); });
      for (const c of fell) why.push(`his ${PLAIN_DIM[c.dim]} ${c.op === ">=" ? "dropped below" : "rose above"} what ${prev.archetype} needs`);
    }
  }
  return { same: false, text: `New role: ${prev.archetype} in ${prev.season_label}${why.length ? `. This season ${why.join(", and ")}.` : ". The underlying numbers moved only slightly."}` };
}
