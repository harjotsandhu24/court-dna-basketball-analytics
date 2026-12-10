/**
 * Archetype explanations for ordinary fans (owner, Phase 2 final review): the basketball takeaway first, real
 * statistics second, percentiles and rules last (behind "How this was decided").
 *
 * Accuracy rules this follows:
 *  - Words come from the season's actual percentile band (same thresholds as everywhere: 90+ = top 10% of eligible
 *    players, 75+ = top quarter, 55+ = above the middle). Nothing says "among the league's most…" below the 90th.
 *  - Scoring is a scoring LOAD (points per 100 possessions and usage), not points per game, so its stat line gives
 *    PPG with its own rank among the same eligible players — e.g. Giannis 2025-26: tied for the top Scoring value,
 *    but 9th in PPG (27.6) — so volume, rate and quality aren't confused.
 *  - Every stat shown is a stored value for that season; no stat is invented for a condition the data can't show.
 * The archetype itself and the rules are unchanged (lib/archetypeRules.ts replays analysis/step4_archetypes.py).
 */
import { ARCHETYPE_RULES, explainArchetype, shownAgainst, type ArchetypeExplanation } from "./archetypeRules";
import { DIMENSION_DISPLAY_LABEL } from "./courtPrint";
import type { TraitDimension } from "./config";
import { fmt1 } from "./format";
import type { PlayerSeasonRecord, SeasonBenchmarks } from "./types";

/** One plain sentence per archetype: what the role looks like on the floor. */
export const ARCHETYPE_LEAD: Record<string, string> = {
  "Defensive Anchor": "A big man whose job is defense and rebounding, not scoring.",
  "Glass-Cleaning Big": "A big man who makes his mark on the boards more than as a scorer.",
  "Stretch Big": "A big man who spaces the floor by shooting threes.",
  "Interior Scorer": "A big man who does his scoring close to the basket and at the free-throw line.",
  "Primary Creator": "The offense runs through him: he carries the scoring and sets up teammates.",
  "Perimeter Shot Creator": "A perimeter scorer who takes a lot of his shots from three.",
  "Two-Way Scorer": "A high-volume scorer who also makes plays on defense.",
  "3-and-D Wing": "A wing who spreads the floor from three and makes plays on defense, without a big scoring role.",
  Connector: "He moves the ball and defends without needing shots: the glue in a lineup.",
};

export function archetypeLead(archetype: string, posGroup: string, traits: Record<string, number | null | undefined>): string {
  if (archetype.startsWith("Balanced")) return `An all-around ${posGroup.toLowerCase()}: no single part of his game stands out enough to define a specialist role.`;
  // The second Interior Scorer rule (any big with an above-middle scoring role) reads differently from the first.
  if (archetype === "Interior Scorer") {
    const e = explainArchetype(traits, posGroup, archetype);
    if (e.rule && e.rule.conds.length === 1) return "A big man with a real scoring role.";
  }
  return ARCHETYPE_LEAD[archetype] ?? `${archetype}.`;
}

type Band = "top" | "high" | "mid" | "low";
const band = (v: number): Band => (v >= 90 ? "top" : v >= 75 ? "high" : v >= 55 ? "mid" : "low");

/** The takeaway for one Playing Style dimension at a given level, in basketball words. */
const PHRASE: Record<TraitDimension, Record<Band, string>> = {
  Scoring: { top: "One of the league’s biggest scoring roles when he’s on the floor", high: "A big scoring role when he’s on the floor", mid: "A real scoring role", low: "Doesn’t need many shots" },
  Efficiency: { top: "One of the league’s most efficient scorers", high: "An efficient scorer", mid: "Scores a bit more efficiently than most", low: "Not an especially efficient scorer" },
  Playmaking: { top: "One of the league’s most active passers", high: "Creates a lot for teammates", mid: "Shares the ball well", low: "Not a primary passer" },
  Rebounding: { top: "Grabs one of the league’s biggest shares of rebounds", high: "Grabs a big share of rebounds", mid: "Rebounds a bit more than most", low: "Not a big rebounder" },
  "Defensive Activity": { top: "Among the league’s most active defenders (steals and blocks)", high: "Very active on defense (steals and blocks)", mid: "Active on defense", low: "Doesn’t rack up many steals or blocks" },
  "Rim Pressure": { top: "Attacks the basket and gets to the line constantly", high: "Attacks the basket and gets to the line often", mid: "Gets to the basket and the line regularly", low: "Rarely attacks the basket" },
  "Perimeter Profile": { top: "Lives beyond the three-point line", high: "Takes a lot of threes", mid: "Shoots threes regularly", low: "Rarely shoots threes" },
};

const pct = (v: number | null | undefined) => (v == null ? null : `${Math.round(v * 100)}%`);

/** PPG rank among the season's eligible players (500+ min, 20+ games); null for a player outside that group. */
export function ppgRank(rec: PlayerSeasonRecord, bm: SeasonBenchmarks | null): { rank: number; of: number } | null {
  const list = bm?.[String(rec.season)]?.ppg_desc;
  const pts = rec.basic.pts;
  if (!list || pts == null || (rec.mp ?? 0) < 500 || (rec.g ?? 0) < 20) return null;
  return { rank: 1 + list.filter((x) => x > pts + 1e-9).length, of: list.length };
}

const ordinalWord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;

/** The real statistic behind a dimension, worded as a fact about this season. */
export function fanStat(rec: PlayerSeasonRecord, dim: TraitDimension, bm: SeasonBenchmarks | null): string | null {
  const b = rec.basic;
  switch (dim) {
    case "Scoring": {
      if (b.pts == null) return null;
      const r = ppgRank(rec, bm);
      const g = rec.g ?? 0;
      const mpg = g ? (rec.mp ?? 0) / g : 0;
      if (!r) return `${fmt1(b.pts)} points per game in ${g} games (too few games to rank)`;
      // Scoring is per possession, so a high Scoring percentile with a modest PPG rank usually means limited minutes:
      // say so rather than leave the two numbers looking contradictory (Kobe 1997-98: 15.4 PPG in 26 minutes).
      const lags = r.rank / r.of > 1 - (rec.traits.Scoring ?? 0) / 100 + 0.1;
      return `${fmt1(b.pts)} points per game, ${ordinalWord(r.rank)} of ${r.of} eligible players${lags && mpg ? `, in ${Math.round(mpg)} minutes a night` : ""}`;
    }
    case "Efficiency": return b.fg_percent != null ? `${(b.fg_percent * 100).toFixed(1)}% from the field` : null;
    case "Playmaking": return b.ast != null ? `${fmt1(b.ast)} assists per game` : null;
    case "Rebounding": return b.trb != null ? `${fmt1(b.trb)} rebounds per game` : null;
    case "Defensive Activity": return b.stl != null && b.blk != null ? `${fmt1(b.stl)} steals and ${fmt1(b.blk)} blocks per game` : null;
    case "Rim Pressure": {
      // The rating is shots at the rim plus free-throw rate. Only the rim share is a stored raw stat, so the free-throw
      // part is described against the eligible-player average from its standardized value (z-score), not invented.
      const v = pct(rec.shot_dna?.percent_fga_from_x0_3_range);
      const ftr = rec.vector?.f_tr;
      const line = ftr == null ? "" : ftr >= 1 ? "; draws free throws far more often than the average eligible player" : ftr > 0 ? "; draws free throws more often than the average eligible player" : "";
      return v ? `${v} of his shots come within 3 feet of the rim${line}` : null;
    }
    case "Perimeter Profile": { const v = pct(rec.shot_dna?.percent_fga_from_x3p_range); return v ? `${v} of his shots are threes` : null; }
  }
}

export interface FanReason {
  dim: TraitDimension;
  takeaway: string;
  stat: string | null;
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
  /** The rule behind it, for "How this was decided". */
  details: FanDetail[];
  balanced: { closest: string; needs: string } | null;
  explanation: ArchetypeExplanation;
}

/** The archetype in fan terms for one season. */
export function fanArchetype(rec: PlayerSeasonRecord, bm: SeasonBenchmarks | null): FanArchetype {
  const ex = explainArchetype(rec.traits, rec.pos_group, rec.archetype);
  const reasons: FanReason[] = ex.evidence.map((c) => {
    const v = rec.traits[c.dim] as number;
    const rule = ex.rule!.conds.find((x) => x.dim === c.dim)!;
    // A "below" condition is about NOT doing much of it, so use the low wording whatever the band.
    const b = rule.op === "<" ? "low" : band(v);
    return { dim: c.dim, takeaway: PHRASE[c.dim][b], stat: fanStat(rec, c.dim, bm) };
  });
  let balanced: FanArchetype["balanced"] = null;
  if (!ex.rule) {
    // A balanced season: show his strongest two dimensions as the takeaway, and the closest specialist role.
    const top = (Object.keys(DIMENSION_DISPLAY_LABEL) as TraitDimension[])
      .filter((d) => rec.traits[d] != null)
      .sort((a, b) => (rec.traits[b] as number) - (rec.traits[a] as number))
      .slice(0, 2);
    for (const d of top) reasons.push({ dim: d, takeaway: PHRASE[d][band(rec.traits[d] as number)], stat: fanStat(rec, d, bm) });
    const m = ex.nearMisses[0];
    if (m) {
      const need = m.missed.need.startsWith("below") ? `${m.missed.need} percentile` : `at the ${m.missed.need.replace(" or higher", "")} percentile or higher`;
      balanced = { closest: m.archetype, needs: `${m.missed.label} ${need} (he was ${ordinalWord(Math.round(m.missed.value))})` };
    }
  }
  const details: FanDetail[] = ex.rule
    ? ex.evidence.map((c) => ({ label: c.label, value: c.value, need: c.need, met: c.met }))
    : ex.nearMisses.map((m) => ({ label: `${m.missed.label} (for ${m.archetype})`, value: m.missed.value, need: m.missed.need, met: false }));
  return { archetype: rec.archetype, lead: archetypeLead(rec.archetype, rec.pos_group, rec.traits), reasons, details, balanced, explanation: ex };
}

/** How the role relates to his previous season, in plain words. */
export function fanContext(prev: PlayerSeasonRecord | null, cur: PlayerSeasonRecord): { same: boolean; text: string } | null {
  if (!prev) return null;
  if (prev.archetype === cur.archetype) return { same: true, text: `Same role as in ${prev.season_label}.` };
  const why: string[] = [];
  if (prev.pos_group !== cur.pos_group) {
    why.push(`he was listed as a ${cur.pos_group.toLowerCase()} this season (a ${prev.pos_group.toLowerCase()} in ${prev.season_label}), so different roles apply`);
  } else {
    const now = explainArchetype(cur.traits, cur.pos_group, cur.archetype);
    const rose = (now.rule?.conds ?? []).filter((c) => {
      const was = prev.traits[c.dim];
      return was != null && (c.op === ">=" ? was < c.at : was >= c.at);
    });
    for (const c of rose) why.push(`his ${PLAIN_DIM[c.dim]} ${c.op === ">=" ? "grew" : "shrank"} enough to fit this role`);
    if (!rose.length) {
      const old = ARCHETYPE_RULES.find((r) => r.archetype === prev.archetype && (!r.groups || r.groups.includes(cur.pos_group as "Guard")));
      const fell = (old?.conds ?? []).filter((c) => { const v = cur.traits[c.dim]; return v != null && (c.op === ">=" ? v < c.at : v >= c.at); });
      for (const c of fell) why.push(`his ${PLAIN_DIM[c.dim]} ${c.op === ">=" ? "dropped below" : "rose above"} what ${prev.archetype} needs`);
    }
  }
  return { same: false, text: `New role: ${prev.archetype} in ${prev.season_label}${why.length ? `. This season ${why.join(", and ")}.` : ". The underlying numbers moved only slightly."}` };
}

const PLAIN_DIM: Record<TraitDimension, string> = {
  Scoring: "scoring load",
  Efficiency: "shooting efficiency",
  Playmaking: "playmaking",
  Rebounding: "rebounding",
  "Defensive Activity": "defensive activity (steals and blocks)",
  "Rim Pressure": "attacks on the basket",
  "Perimeter Profile": "three-point volume",
};

export { shownAgainst };
