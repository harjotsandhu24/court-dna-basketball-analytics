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
import { MEASURE, RATING_INPUTS, STANDOUT_SHARE, compare, type Compared } from "./statCompare";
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
  "Scoring Big": "A big man with a real scoring role, without the rim pressure of an Interior Scorer.",
};
/** The scoring-based Big fallback's lead (shown as "Scoring Big"); kept as a name for existing callers and tests. */
export const INTERIOR_SECOND_RULE = ARCHETYPE_LEAD["Scoring Big"];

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

/**
 * Tier 2 of the evidence hierarchy (CLAUDE.md): what a player does more than the average eligible player, for cards
 * with no top-15 standout. Each phrase ends before "than the average eligible player", claims only a comparison, and
 * names rates as rates (a steal rate is steals per opponent possession, not a count).
 */
export const TENDENCY_VERB: Partial<Record<ExplainStatKey, string>> = {
  usg: "uses more of his team’s plays",
  pts100: "scores more per possession",
  ts: "shoots more efficiently",
  ast_pct: "assists on a larger share of teammate baskets",
  tov_pct: "turns the ball over on fewer of his plays",
  trb_pct: "grabs more of the available rebounds",
  stl_pct: "gets steals on more opponent possessions",
  blk_pct: "blocks a larger share of opponent shots",
  rim: "takes more of his shots at the rim",
  ftr: "draws more free throws per shot",
  three: "takes more of his shots from three",
  dist: "shoots from farther out",
};
export const THAN_AVG = "than the average eligible player";
export const NEAR_AVG = "as the average eligible player";
/**
 * A met condition whose inputs are within TENDENCY_MIN_GAP of the eligible-player average (a rating can clear its line
 * while the measurements sit near the mean): stated as about average, never as a strength. Each phrase ends before
 * NEAR_AVG, which they share.
 */
export const NEAR_VERB: Partial<Record<ExplainStatKey, string>> = {
  usg: "uses about as many of his team’s plays",
  pts100: "scores about as much per possession",
  ts: "shoots about as efficiently",
  ast_pct: "assists on about the same share of teammate baskets",
  tov_pct: "turns the ball over about as often",
  trb_pct: "grabs about the same share of rebounds",
  stl_pct: "gets steals on about as many opponent possessions",
  blk_pct: "blocks about the same share of opponent shots",
  rim: "takes about as many of his shots at the rim",
  ftr: "draws about as many free throws per shot",
  three: "takes about as many of his shots from three",
  dist: "shoots from about the same distance",
};
const NOUN: Record<string, string> = { Guard: "A guard", Wing: "A wing", Big: "A big man" };
/** Balanced = no rule matched; it says nothing about being well-rounded. */
export const BALANCED_TAIL = "but his overall mix doesn’t match a specialist role";
/** Balanced, unranked (no numbers to compare). */
export const balancedLead = (posGroup: string) => `${NOUN[posGroup] ?? "A player"} whose overall mix doesn’t match a specialist role.`;
/** Tier 3: a ranked balanced season where nothing clears the tendency line. */
export const evenLead = (posGroup: string) => `${NOUN[posGroup] ?? "A player"} with no part of his game clearly above the eligible-player average, so no specialist role fits.`;
/** A tendency must be at least this far from the eligible-player average (share of the average), in his favour. */
export const TENDENCY_MIN_GAP = 0.1;
/** …and rank in this share of eligible players (top half), so a skewed average can't make an ordinary value look high. */
export const TENDENCY_MAX_SHARE = 0.5;
/** One phrase per idea: usage covers points per 100; three-point share covers shot distance. */
const SAME_IDEA: Partial<Record<ExplainStatKey, ExplainStatKey>> = { pts100: "usg", dist: "three" };
const ALL_INPUTS = Object.keys(TENDENCY_VERB) as ExplainStatKey[];

const gapOf = (key: ExplainStatKey, s: ExplainStat, avg: number) => (MEASURE[key]!.lowerBetter ? avg - s[0] : s[0] - avg) / Math.abs(avg);
const ranked = (s: ExplainStat | undefined): s is ExplainStat => !!s && s[1] != null && s[2] != null;
const shareOf = (s: ExplainStat) => s[1]! / s[2]!;

/** Is this measured input a meaningful tendency (tier 2)? Needs a rank, so only eligible seasons qualify. */
export function isTendency(key: ExplainStatKey, s: ExplainStat | undefined, avg: number | undefined): boolean {
  if (!MEASURE[key] || !ranked(s) || avg == null || avg === 0) return false;
  return gapOf(key, s, avg) >= TENDENCY_MIN_GAP && shareOf(s) <= TENDENCY_MAX_SHARE;
}
/** Within TENDENCY_MIN_GAP of the eligible-player average either way (ranked seasons only). */
export function isNearAverage(key: ExplainStatKey, s: ExplainStat | undefined, avg: number | undefined): boolean {
  if (!MEASURE[key] || !ranked(s) || avg == null || avg === 0) return false;
  return Math.abs(gapOf(key, s, avg)) < TENDENCY_MIN_GAP;
}

/** Best share first, one per idea. */
function onePerIdea(keys: ExplainStatKey[], st: SeasonStats): ExplainStatKey[] {
  const out: ExplainStatKey[] = [];
  for (const k of [...keys].sort((a, b) => shareOf(st[a]!) - shareOf(st[b]!))) if (!out.some((o) => (SAME_IDEA[o] ?? o) === (SAME_IDEA[k] ?? k))) out.push(k);
  return out;
}
/** Balanced: inputs ranked in the top 15 (tier 1), best first, one per idea, at most two. */
function balancedTop15(st: SeasonStats | null): ExplainStatKey[] {
  return st ? onePerIdea(ALL_INPUTS.filter((k) => ranked(st[k]) && st[k]![1]! <= EVIDENCE_MAX_RANK), st).slice(0, EVIDENCE_MAX) : [];
}
/** Balanced: tendencies (tier 2), best rank first, one per idea, at most two. */
function balancedTendencies(st: SeasonStats | null, avg: Avg): ExplainStatKey[] {
  return st ? onePerIdea(ALL_INPUTS.filter((k) => isTendency(k, st[k], avg?.[k] ?? undefined)), st).slice(0, 2) : [];
}

/**
 * What a met ("at or above") condition's measurements support, strongest first: top-quarter standouts (all of them,
 * one per idea, named as strengths); else the best tendency (more than average); else the best near-average input
 * (about average); else nothing measurable (the rating is restated without intensity).
 */
type CondPick = { kind: "standout"; keys: ExplainStatKey[] } | { kind: "tendency" | "near"; keys: [ExplainStatKey] } | null;
function pickForCond(dim: TraitDimension, st: SeasonStats, avg: Avg): CondPick {
  const ks = RATING_INPUTS[dim].filter((k) => ranked(st[k]) && avg?.[k] != null);
  const standout = ks.filter((k) => shareOf(st[k]!) <= STANDOUT_SHARE);
  // unchanged rule for strengths: usage covers points per 100; three-point share covers shot distance
  if (standout.length) return { kind: "standout", keys: standout.filter((k) => !(SAME_IDEA[k] && standout.includes(SAME_IDEA[k]!))) };
  const best = (f: (k: ExplainStatKey) => boolean) => onePerIdea(ks.filter(f), st)[0];
  const t = best((k) => isTendency(k, st[k], avg![k]!));
  if (t) return { kind: "tendency", keys: [t] };
  const n = best((k) => isNearAverage(k, st[k], avg![k]!));
  return n ? { kind: "near", keys: [n] } : null;
}

const join = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

export function measuresFor(dim: TraitDimension, st: SeasonStats | null, avg: Avg): Compared[] {
  return RATING_INPUTS[dim].map((k) => compare(k, st?.[k], avg?.[k])).filter((c): c is Compared => c != null);
}

/** The lead sentence. Without measurements it falls back to restating the rule. */
export function archetypeLead(rec: Pick<PlayerSeasonRecord, "archetype" | "pos_group" | "traits">, st: SeasonStats | null = null, avg: Avg = null): string {
  const { archetype, pos_group: posGroup, traits } = rec;
  const noun = NOUN[posGroup] ?? "A player";
  if (archetype.startsWith("Balanced")) {
    // Unranked (ineligible) or not yet loaded: nothing to compare, so no claim either way.
    if (!st || !ALL_INPUTS.some((k) => ranked(st[k]))) return balancedLead(posGroup);
    const top = balancedTop15(st);
    if (top.length) return `${noun} who ${join(top.map((k) => STANDOUT_VERB[k]!))}, ${BALANCED_TAIL}.`;
    const t = balancedTendencies(st, avg);
    return t.length ? `${noun} who ${join(t.map((k) => TENDENCY_VERB[k]!))} ${THAN_AVG}, ${BALANCED_TAIL}.` : evenLead(posGroup);
  }
  const ex = explainArchetype(traits, posGroup, archetype);
  if (!ex.rule) return ARCHETYPE_LEAD[archetype] ?? `${archetype}.`;
  if (!st) return ARCHETYPE_LEAD[ex.display] ?? `${ex.display}.`;
  const strong: string[] = [], more: string[] = [], near: string[] = [], plain: string[] = [];
  let tail = "";
  for (const c of ex.rule.conds) {
    if (c.op === "<") {
      const usg = measuresFor(c.dim, st, avg).find((m) => m.key === "usg");
      if (usg && !usg.standout) tail = `, ${NOT_PRIMARY}`;
      continue;
    }
    const p = pickForCond(c.dim, st, avg);
    if (!p) plain.push(RATING_VERB[c.dim]);
    else if (p.kind === "standout") strong.push(...p.keys.map((k) => STANDOUT_VERB[k]!));
    else if (p.kind === "tendency") more.push(TENDENCY_VERB[p.keys[0]]!);
    else near.push(NEAR_VERB[p.keys[0]]!);
  }
  // strengths first; comparisons share one "than the average eligible player", near-average ones one "as the average …"
  const parts = [...strong, ...plain, ...(more.length ? [`${join(more)} ${THAN_AVG}`] : []), ...(near.length ? [`${join(near)} ${NEAR_AVG}`] : [])];
  // Archetypes open to every position (Primary Creator, Two-Way Scorer, Connector) describe what he does, not his listed
  // position: a power forward is grouped as a Big, but Tatum or Durant creating offense isn't "a big man" (owner, Dec 28,
  // wording only; the grouping and the archetype rules are unchanged).
  const who = ex.rule.groups ? noun : "A player";
  return `${who} who ${join(parts)}${tail}.`;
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
  const make = (key: ExplainStatKey, name: string, fmt: (v: number) => string, perGame: boolean): Evidence | null => {
    const s = st[key];
    if (!s || s[1] == null || s[2] == null || s[1] > EVIDENCE_MAX_RANK) return null;
    const ord = `${s[1]}${s[1] % 100 >= 11 && s[1] % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[s[1] % 10] ?? "th"}`;
    return { key, name, value: fmt(s[0]), rank: `${s[3] ? "tied " : ""}${ord} of ${s[2]} eligible players`, rankNum: s[1], perGame };
  };
  // Balanced: verified top-15 inputs the lead names (no rule, so no per-game fallback)
  if (rec.archetype.startsWith("Balanced")) return balancedTop15(st).map((k) => make(k, MEASURE[k]!.name.replace(" (lower is better)", ""), MEASURE[k]!.fmt, false)!);
  if (!ex.rule) return [];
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

/** Tier 2: a measured tendency shown with the eligible-player average (no rank claim). */
export interface Observation {
  key: ExplainStatKey;
  name: string;
  value: string;
  /** "Eligible-player average: 2.6". */
  avg: string;
}

/**
 * Tier 2 card lines, only when tier 1 (cardEvidence) has nothing: up to two measured inputs, his value beside the
 * eligible-player average. Specialists: from the conditions the season met (never a "below" condition), one per
 * condition, the measurement the lead names (pickForCond: standout, tendency or near-average). Balanced: the
 * tendencies the lead names. Ineligible seasons have no ranks, so never qualify.
 */
export function cardObservations(rec: PlayerSeasonRecord, st: SeasonStats | null, avg: Avg): Observation[] {
  if (!st || !eligibleSeason(rec)) return [];
  const make = (k: ExplainStatKey): Observation => ({ key: k, name: MEASURE[k]!.name.replace(" (lower is better)", ""), value: MEASURE[k]!.fmt(st[k]![0]), avg: `Eligible-player average: ${MEASURE[k]!.fmt(avg![k]!)}` });
  if (rec.archetype.startsWith("Balanced")) return balancedTendencies(st, avg).map(make);
  const ex = explainArchetype(rec.traits, rec.pos_group, rec.archetype);
  if (!ex.rule) return [];
  const picks: ExplainStatKey[] = [];
  for (const c of ex.rule.conds) {
    if (c.op === "<") continue;
    // the same measurement the lead names for this condition (standout: the best-ranked one), shown beside the average
    const p = pickForCond(c.dim, st, avg);
    if (p) picks.push([...p.keys].sort((a, b) => shareOf(st[a]!) - shareOf(st[b]!))[0]);
  }
  return onePerIdea(picks, st).slice(0, EVIDENCE_MAX).map(make);
}

export interface FanArchetype {
  archetype: string;
  lead: string;
  /** At most two standout statistics for the card itself; the rest lives in the details. */
  evidence: Evidence[];
  /** Tier 2, only when `evidence` is empty: at most two tendencies beside the eligible-player average. */
  observations: Observation[];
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
  // A rule shown under its own name (Scoring Big) also lists the line it didn't reach for the stored role it shares a
  // label with (Interior Scorer's rim pressure), so "How this was decided" explains the role actually applied.
  const details: FanDetail[] = ex.rule
    ? [...ex.evidence.map((c) => ({ label: c.label, value: c.value, need: c.need, met: c.met })),
       ...(ex.rule.display ? ex.nearMisses.filter((m) => m.archetype === ex.archetype).map((m) => ({ label: `${m.missed.label} (for ${m.archetype})`, value: m.missed.value, need: m.missed.need, met: false })) : [])]
    : ex.nearMisses.map((m) => ({ label: `${m.missed.label} (for ${m.archetype})`, value: m.missed.value, need: m.missed.need, met: false }));
  const near = !ex.rule && ex.reproduced ? ex.nearMisses[0] : undefined;
  const evidence = cardEvidence(rec, st);
  return {
    archetype: ex.display,
    lead: archetypeLead(rec, st, avg),
    evidence,
    observations: evidence.length ? [] : cardObservations(rec, st, avg),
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
  // Roles are compared and named as shown (an Interior Scorer and a Scoring Big are different roles).
  const prevEx = explainArchetype(prev.traits, prev.pos_group, prev.archetype), curEx = explainArchetype(cur.traits, cur.pos_group, cur.archetype);
  const prevName = prevEx.display, curName = curEx.display;
  if (prevName === curName) return { same: true, text: `Same role as in ${prev.season_label}.`, short: `Same role as in ${prev.season_label}.` };
  const ps = explain?.[String(prev.season)] ?? null, cs = explain?.[String(cur.season)] ?? null;
  const why: string[] = [];
  if (prev.pos_group !== cur.pos_group) {
    why.push(`he was listed as a ${cur.pos_group.toLowerCase()} (a ${prev.pos_group.toLowerCase()} in ${prev.season_label}), so different roles apply`);
  } else {
    const now = curEx;
    const crossed = (now.rule?.conds ?? []).filter((c) => {
      const was = prev.traits[c.dim];
      return was != null && (c.op === ">=" ? was < c.at : was >= c.at);
    });
    for (const c of crossed) why.push(`his ${DIMENSION_DISPLAY_LABEL[c.dim]} rating ${c.op === ">=" ? `reached the ${curName} line` : `fell under the ${curName} limit`}${inputChanges(c.dim, ps, cs)}`);
    if (!crossed.length) {
      const old = prevEx.rule ?? ARCHETYPE_RULES.find((r) => r.archetype === prev.archetype && (!r.groups || r.groups.includes(cur.pos_group as "Guard")));
      const fell = (old?.conds ?? []).filter((c) => { const v = cur.traits[c.dim]; return v != null && (c.op === ">=" ? v < c.at : v >= c.at); });
      for (const c of fell) why.push(`his ${DIMENSION_DISPLAY_LABEL[c.dim]} rating ${c.op === ">=" ? `fell below the ${prevName} line` : `rose above the ${prevName} limit`}${inputChanges(c.dim, ps, cs)}`);
    }
  }
  return {
    same: false,
    text: `New role: ${prevName} in ${prev.season_label}${why.length ? `. This season ${why.join("; and ")}.` : ". The underlying numbers moved only slightly."}`,
    short: `New role: he was ${/^[AEIOU]/.test(prevName) ? "an" : "a"} ${prevName} in ${prev.season_label}.`,
  };
}
