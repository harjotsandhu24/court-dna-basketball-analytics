/**
 * Archetype explanations for ordinary fans, shared by every player-season (Phase 2 final review, Dec 10).
 *
 *  1. Lead: a short basketball description built from what actually stands out. For each condition of the rule the
 *     season met, it names the measured components ranked in the top quarter of that season's eligible players
 *     ("protects the rim", "rebounds at a high rate"); a component that is ordinary is never called a strength just
 *     because the combined rating is high (Gobert 2025-26: block rate T-26th, steal rate T-283rd -> "protects the rim",
 *     not "gets steals and blocks"). If no component stands out, it restates the rating without intensity. A "below"
 *     condition becomes "without being a primary scoring option" only when his usage rate isn't top-quarter.
 *  2. Rows: one per condition, each listing the rating's measured inputs with the eligible-player average and his rank
 *     (lib/statCompare.ts). Per-game box-score numbers are a labelled "Per game:" line, never ranked or used as proof.
 *  3. Role changes: which rating crossed which rule line, with the measured inputs last season -> this season, so a
 *     relative change is never described as a rise in a statistic that didn't rise.
 *  4. Percentiles, thresholds and the rule sit in "How this was decided".
 * Enforced over all 11,635 player-seasons by tests/archetypeFan.test.ts. The archetype and the rules are unchanged.
 */
import { ARCHETYPE_RULES, explainArchetype, type ArchetypeExplanation } from "./archetypeRules";
import { DIMENSION_DISPLAY_LABEL } from "./courtPrint";
import type { TraitDimension } from "./config";
import { fmt1 } from "./format";
import { MEASURE, RATING_INPUTS, compare, type Compared } from "./statCompare";
import type { CareerExplain, ExplainStat, ExplainStatKey, PlayerSeasonRecord, SeasonAverages } from "./types";

type SeasonStats = Partial<Record<ExplainStatKey, ExplainStat>>;
type Avg = Partial<Record<ExplainStatKey, number>> | null | undefined;

/** Rule restatements, used only when the measurements aren't available (e.g. before they load). */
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

/** What a standout component says about him (top quarter of eligible players). */
export const STANDOUT_VERB: Partial<Record<ExplainStatKey, string>> = {
  usg: "is a primary scoring option",
  pts100: "scores at a high rate when he’s on the floor",
  ts: "scores efficiently",
  ast_pct: "sets up teammates",
  tov_pct: "rarely turns the ball over",
  trb_pct: "rebounds at a high rate",
  stl_pct: "gets steals",
  blk_pct: "protects the rim",
  rim: "attacks the rim",
  ftr: "draws free throws",
  three: "shoots from three",
  dist: "takes his shots from distance",
};
/** What the rating alone supports when no single component stands out (no intensity). */
export const RATING_VERB: Record<TraitDimension, string> = {
  Scoring: "has a real scoring role",
  Efficiency: "converts his shots",
  Playmaking: "shares the ball",
  Rebounding: "rebounds",
  "Defensive Activity": "gets steals and blocks",
  "Rim Pressure": "gets to the rim and the free-throw line",
  "Perimeter Profile": "shoots from outside",
};
export const NOT_PRIMARY = "without being a primary scoring option";
const NOUN: Record<string, string> = { Guard: "A guard", Wing: "A wing", Big: "A big man" };

const join = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function measuresFor(dim: TraitDimension, st: SeasonStats | null, avg: Avg): Compared[] {
  return RATING_INPUTS[dim].map((k) => compare(k, st?.[k], avg?.[k])).filter((c): c is Compared => c != null);
}

/** The lead sentence. Without measurements it falls back to restating the rule. */
export function archetypeLead(rec: Pick<PlayerSeasonRecord, "archetype" | "pos_group" | "traits">, st: SeasonStats | null = null, avg: Avg = null): string {
  const { archetype, pos_group: posGroup, traits } = rec;
  if (archetype.startsWith("Balanced")) return balancedLead(posGroup);
  const ex = explainArchetype(traits, posGroup, archetype);
  if (!ex.rule) return ARCHETYPE_LEAD[archetype] ?? `${archetype}.`;
  if (!st) return archetype === "Interior Scorer" && ex.rule.conds.length === 1 ? INTERIOR_SECOND_RULE : (ARCHETYPE_LEAD[archetype] ?? `${archetype}.`);
  const parts: string[] = [];
  let tail = "";
  for (const c of ex.rule.conds) {
    const ms = measuresFor(c.dim, st, avg);
    if (c.op === "<") {
      const usg = ms.find((m) => m.key === "usg");
      if (usg && !usg.standout) tail = `, ${NOT_PRIMARY}`;
      continue;
    }
    const strong = ms.filter((m) => m.standout).map((m) => m.key);
    // one phrase per idea: usage covers points per 100; three-point share covers shot distance
    const keys = strong.filter((k) => !(k === "pts100" && strong.includes("usg")) && !(k === "dist" && strong.includes("three")));
    parts.push(...(keys.length ? keys.map((k) => STANDOUT_VERB[k]!) : [RATING_VERB[c.dim]]));
  }
  return `${NOUN[posGroup] ?? "A player"} who ${join(parts)}${tail}.`;
}

/** Labelled per-game context for a rating (box score only; not the rating's measure). */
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

export interface FanReason {
  dim: TraitDimension;
  label: string;
  measures: Compared[];
  context: string | null;
}

export interface FanDetail {
  label: string;
  value: number;
  need: string;
  met: boolean;
}

/** One standout statistic shown on the card (owner, Dec 10: at most two, top-15 by absolute rank). */
export interface Evidence {
  key: ExplainStatKey;
  name: string;
  value: string;
  /** "4th of 377 eligible players" / "tied 12th of 377 eligible players". */
  rank: string;
  rankNum: number;
  /** A per-game box-score number (used only when none of the rating's own measures qualifies). */
  perGame: boolean;
}

/** A measurement is card evidence only if it ranks this high among the season's eligible players (absolute rank). */
export const EVIDENCE_MAX_RANK = 15;
export const EVIDENCE_MAX = 2;
/** The per-game box-score number for the same activity as a rating, where one exists. */
export const PER_GAME_FOR: Partial<Record<TraitDimension, { key: ExplainStatKey; name: string }[]>> = {
  Scoring: [{ key: "pts", name: "Points per game" }],
  Playmaking: [{ key: "ast", name: "Assists per game" }],
  Rebounding: [{ key: "trb", name: "Rebounds per game" }],
  "Defensive Activity": [{ key: "blk", name: "Blocks per game" }, { key: "stl", name: "Steals per game" }],
};

/**
 * The card's supporting statistics, from the conditions the season met (never a "below" condition): the rating's own
 * measured inputs ranked in the top 15 of eligible players; if none qualifies, the per-game number for the same
 * activity under the same top-15 test (labelled "per game"). Best ranks first, at most two, one per condition. Nothing
 * qualifies -> nothing shown (no forced claim). Ineligible seasons are never ranked, so never have evidence.
 */
export function cardEvidence(rec: PlayerSeasonRecord, st: SeasonStats | null): Evidence[] {
  if (!st || !eligibleSeason(rec)) return [];
  const ex = explainArchetype(rec.traits, rec.pos_group, rec.archetype);
  if (!ex.rule) return [];
  const make = (key: ExplainStatKey, name: string, fmt: (v: number) => string, perGame: boolean): Evidence | null => {
    const s = st[key];
    if (!s || s[1] == null || s[2] == null || s[1] > EVIDENCE_MAX_RANK) return null;
    const ord = `${s[1]}${s[1] % 100 >= 11 && s[1] % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[s[1] % 10] ?? "th"}`;
    return { key, name, value: fmt(s[0]), rank: `${s[3] ? "tied " : ""}${ord} of ${s[2]} eligible players`, rankNum: s[1], perGame };
  };
  const perCond: Evidence[] = [];
  for (const c of ex.rule.conds) {
    if (c.op === "<") continue;
    const own = RATING_INPUTS[c.dim].map((k) => make(k, MEASURE[k]!.name.replace(" (lower is better)", ""), MEASURE[k]!.fmt, false)).filter((e): e is Evidence => e != null);
    const pool = own.length ? own : (PER_GAME_FOR[c.dim] ?? []).map((p) => make(p.key, p.name, (v) => fmt1(v), true)).filter((e): e is Evidence => e != null);
    // tov_pct is "fewest first": a top rank there means rarely turning it over, which is a playmaking strength too
    pool.sort((a, b) => a.rankNum - b.rankNum);
    if (pool[0]) perCond.push(pool[0]);
  }
  return perCond.sort((a, b) => a.rankNum - b.rankNum).slice(0, EVIDENCE_MAX);
}

export interface FanArchetype {
  archetype: string;
  lead: string;
  /** At most two standout statistics for the card itself; the rest lives in the details. */
  evidence: Evidence[];
  reasons: FanReason[];
  /** The comparison group, stated once per card; null without data. */
  rankNote: string | null;
  details: FanDetail[];
  balanced: { closest: string } | null;
  explanation: ArchetypeExplanation;
}

export const eligibleSeason = (r: Pick<PlayerSeasonRecord, "mp" | "g">) => (r.mp ?? 0) >= 500 && (r.g ?? 0) >= 20;

export function rankNoteFor(rec: PlayerSeasonRecord, avg: (Avg & { n?: number }) | null): string | null {
  const n = avg?.n;
  if (!n) return null;
  return eligibleSeason(rec)
    ? `Compared with the ${n} eligible players of ${rec.season_label} (500+ minutes, 20+ games): their average and his rank.`
    : `Not ranked: ${rec.g} games and ${Math.round(rec.mp ?? 0)} minutes in ${rec.season_label}, under the 500 minutes and 20 games needed. Averages are for the ${n} eligible players.`;
}

/** The archetype in fan terms for one season. */
export function fanArchetype(rec: PlayerSeasonRecord, explain: CareerExplain | null, averages: SeasonAverages | null = null): FanArchetype {
  const st = explain?.[String(rec.season)] ?? null;
  const avg = averages?.[String(rec.season)] ?? null;
  const ex = explainArchetype(rec.traits, rec.pos_group, rec.archetype);
  const dims: TraitDimension[] = ex.rule
    ? ex.rule.conds.map((c) => c.dim)
    : (Object.keys(DIMENSION_DISPLAY_LABEL) as TraitDimension[])
        .filter((d) => rec.traits[d] != null && (rec.traits[d] as number) >= 55)
        .sort((a, b) => (rec.traits[b] as number) - (rec.traits[a] as number))
        .slice(0, 2);
  const reasons = dims.map((d) => ({ dim: d, label: DIMENSION_DISPLAY_LABEL[d], measures: measuresFor(d, st, avg), context: perGameContext(rec, d, st) }));
  const details: FanDetail[] = ex.rule
    ? ex.evidence.map((c) => ({ label: c.label, value: c.value, need: c.need, met: c.met }))
    : ex.nearMisses.map((m) => ({ label: `${m.missed.label} (for ${m.archetype})`, value: m.missed.value, need: m.missed.need, met: false }));
  const near = !ex.rule && ex.reproduced ? ex.nearMisses[0] : undefined;
  return {
    archetype: rec.archetype,
    lead: archetypeLead(rec, st, avg),
    evidence: cardEvidence(rec, st),
    reasons,
    rankNote: st ? rankNoteFor(rec, avg) : null,
    details,
    balanced: near ? { closest: near.archetype } : null,
    explanation: ex,
  };
}

/** Last season -> this season for a rating's measured inputs: "block rate 3.9% → 4.5%". */
function inputChanges(dim: TraitDimension, prev: SeasonStats | null, cur: SeasonStats | null): string {
  const out: string[] = [];
  for (const k of RATING_INPUTS[dim]) {
    const a = prev?.[k]?.[0], b = cur?.[k]?.[0], m = MEASURE[k]!;
    if (a != null && b != null) out.push(`${m.name.toLowerCase()} ${m.fmt(a)} → ${m.fmt(b)}`);
  }
  return out.length ? ` (${out.join(", ")})` : "";
}

/**
 * How the role relates to his previous season on record. Every statement is a checked rule-line crossing between the
 * two seasons' stored ratings; the measured inputs are shown as they were, so a rating that rose because others fell
 * isn't described as the player doing more.
 */
export function fanContext(prev: PlayerSeasonRecord | null, cur: PlayerSeasonRecord, explain: CareerExplain | null = null): { same: boolean; text: string; short: string } | null {
  if (!prev) return null;
  if (prev.archetype === cur.archetype) return { same: true, text: `Same role as in ${prev.season_label}.`, short: `Same role as in ${prev.season_label}.` };
  const ps = explain?.[String(prev.season)] ?? null, cs = explain?.[String(cur.season)] ?? null;
  const why: string[] = [];
  if (prev.pos_group !== cur.pos_group) {
    why.push(`he was listed as a ${cur.pos_group.toLowerCase()} (a ${prev.pos_group.toLowerCase()} in ${prev.season_label}), so different roles apply`);
  } else {
    const now = explainArchetype(cur.traits, cur.pos_group, cur.archetype);
    const crossed = (now.rule?.conds ?? []).filter((c) => {
      const was = prev.traits[c.dim];
      return was != null && (c.op === ">=" ? was < c.at : was >= c.at);
    });
    for (const c of crossed) why.push(`his ${DIMENSION_DISPLAY_LABEL[c.dim]} rating ${c.op === ">=" ? `reached the ${cur.archetype} line` : `fell under the ${cur.archetype} limit`}${inputChanges(c.dim, ps, cs)}`);
    if (!crossed.length) {
      const old = ARCHETYPE_RULES.find((r) => r.archetype === prev.archetype && (!r.groups || r.groups.includes(cur.pos_group as "Guard")));
      const fell = (old?.conds ?? []).filter((c) => { const v = cur.traits[c.dim]; return v != null && (c.op === ">=" ? v < c.at : v >= c.at); });
      for (const c of fell) why.push(`his ${DIMENSION_DISPLAY_LABEL[c.dim]} rating ${c.op === ">=" ? `fell below the ${prev.archetype} line` : `rose above the ${prev.archetype} limit`}${inputChanges(c.dim, ps, cs)}`);
    }
  }
  return {
    same: false,
    text: `New role: ${prev.archetype} in ${prev.season_label}${why.length ? `. This season ${why.join("; and ")}.` : ". The underlying numbers moved only slightly."}`,
    short: `New role: he was ${/^[AEIOU]/.test(prev.archetype) ? "an" : "a"} ${prev.archetype} in ${prev.season_label}.`,
  };
}
