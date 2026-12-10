/**
 * Archetype explanations for ordinary fans: the basketball takeaway first, measured statistics second, percentiles
 * and rules last (behind "How this was decided"). Shared by every player-season; nothing here is per player.
 *
 * What each kind of sentence is allowed to claim (Phase 2 factual audit, Dec 9; enforced by tests/archetypeFan.test.ts
 * over all 11,635 stored player-seasons):
 *  - The lead restates only the conditions of the rule the season met (lib/archetypeRules.ts replays
 *    analysis/step4_archetypes.py), so it is true by construction for every season with that archetype.
 *  - A reason's takeaway is a Playing Style percentile in words, from fixed bands against that season's eligible
 *    players (500+ minutes, 20+ games): "as much as almost anyone / one of the league's…" 90th+, "a lot" 75th+,
 *    "more than most" 55th+. Conditions that require being BELOW a line use wording that only claims that.
 *  - A reason's stat line is a measured statistic for that season (scripts/build_career_explain.py: box score, shot
 *    shares, and free-throw rate / true shooting from the pipeline's own Advanced.csv), and a rank only against that
 *    season's eligible players, "tied for" when shared. Players outside that group are never ranked. A missing stat
 *    is left out, never estimated, and never described from a standardized value.
 * The archetype itself and the rules are unchanged.
 */
import { ARCHETYPE_RULES, explainArchetype, type ArchetypeExplanation } from "./archetypeRules";
import { DIMENSION_DISPLAY_LABEL } from "./courtPrint";
import type { TraitDimension } from "./config";
import { fmt1 } from "./format";
import type { CareerExplain, ExplainStat, ExplainStatKey, PlayerSeasonRecord } from "./types";

/** One plain sentence per archetype, restating only what its rule requires. */
export const ARCHETYPE_LEAD: Record<string, string> = {
  "Defensive Anchor": "A big man who rebounds and racks up blocks and steals, without a featured scoring role.",
  "Glass-Cleaning Big": "A big man who rebounds a lot, without a featured scoring role.",
  "Stretch Big": "A big man who takes a lot of his shots from the outside.",
  "Interior Scorer": "A big man with a real scoring role who gets to the rim or the free-throw line a lot.",
  "Primary Creator": "The offense runs through him: a big scoring role and a lot of playmaking.",
  "Perimeter Shot Creator": "A scorer who takes a lot of his shots from the outside.",
  "Two-Way Scorer": "A big scorer who also racks up steals and blocks.",
  "3-and-D Wing": "A wing who shoots from the outside and racks up steals and blocks, without a big scoring role.",
  Connector: "He sets up teammates and racks up steals and blocks without needing many shots.",
};
const INTERIOR_SECOND_RULE = "A big man with a real scoring role.";

export function archetypeLead(archetype: string, posGroup: string, traits: Record<string, number | null | undefined>): string {
  if (archetype.startsWith("Balanced")) return `An all-around ${posGroup.toLowerCase()}: no single part of his game fits a specialist role.`;
  if (archetype === "Interior Scorer") {
    // The pipeline's second Interior Scorer rule needs only an above-middle scoring role.
    const e = explainArchetype(traits, posGroup, archetype);
    if (e.rule && e.rule.conds.length === 1) return INTERIOR_SECOND_RULE;
  }
  return ARCHETYPE_LEAD[archetype] ?? `${archetype}.`;
}

export type Band = "top" | "high" | "mid";
export const BAND_MIN: Record<Band, number> = { top: 90, high: 75, mid: 55 };
const band = (v: number): Band | null => (v >= 90 ? "top" : v >= 75 ? "high" : v >= 55 ? "mid" : null);

/** The takeaway for one Playing Style dimension at or above a band, in basketball words. */
export const PHRASE: Record<TraitDimension, Record<Band, string>> = {
  Scoring: { top: "One of the league’s biggest scoring roles when he’s on the floor", high: "A big scoring role when he’s on the floor", mid: "A real scoring role" },
  Efficiency: { top: "One of the league’s most efficient scorers", high: "An efficient scorer", mid: "Scores more efficiently than most" },
  Playmaking: { top: "Sets up teammates as much as almost anyone", high: "Sets up teammates a lot", mid: "Sets up teammates more than most" },
  Rebounding: { top: "Grabs one of the league’s biggest shares of rebounds", high: "Grabs a big share of rebounds", mid: "Rebounds more than most" },
  "Defensive Activity": { top: "Racks up steals and blocks at one of the league’s highest rates", high: "Racks up a lot of steals and blocks", mid: "Gets more steals and blocks than most" },
  "Rim Pressure": { top: "Gets to the rim or the free-throw line as much as almost anyone", high: "Gets to the rim or the free-throw line a lot", mid: "Gets to the rim or the free-throw line more than most" },
  "Perimeter Profile": { top: "Takes as many of his shots from the outside as almost anyone", high: "Takes a lot of his shots from the outside", mid: "Shoots from the outside more than most" },
};
/** Conditions that require being below a line (only Scoring is used that way by the rules). */
export const BELOW_PHRASE: Record<number, string> = { 55: "Not a featured scorer", 75: "Not a high-volume scorer" };

const pct = (v: number) => `${Math.round(v * 100)}%`;
const ordinalWord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
/** "9th of 377 eligible players" / "tied for 37th of 377 eligible players"; null when he isn't in the eligible group. */
export function rankWords(s: ExplainStat | undefined): string | null {
  if (!s || s[1] == null || s[2] == null) return null;
  return `${s[3] ? "tied for " : ""}${ordinalWord(s[1])} of ${s[2]} eligible players`;
}

type SeasonStats = Partial<Record<ExplainStatKey, ExplainStat>>;

/** The measured statistic behind a dimension, as a fact about this season; null when it isn't measured. */
export function fanStat(rec: PlayerSeasonRecord, dim: TraitDimension, st: SeasonStats | null): string | null {
  if (!st) return null;
  const v = (k: ExplainStatKey) => st[k]?.[0];
  switch (dim) {
    case "Scoring": {
      const pts = v("pts");
      if (pts == null) return null;
      const r = rankWords(st.pts);
      const g = rec.g ?? 0;
      if (!r) return `${fmt1(pts)} points per game in ${g} games (too few to rank)`;
      // Scoring is per possession, so a big scoring role with a modest PPG rank usually means limited minutes: say so
      // rather than leave the two numbers looking contradictory.
      const [, rank, of] = st.pts!;
      const lags = rank! / of! > 1 - (rec.traits.Scoring ?? 0) / 100 + 0.1;
      const mpg = g ? (rec.mp ?? 0) / g : 0;
      return `${fmt1(pts)} points per game, ${r}${lags && mpg ? `, in ${Math.round(mpg)} minutes a night` : ""}`;
    }
    case "Efficiency": {
      const ts = v("ts");
      if (ts == null) return null;
      const r = rankWords(st.ts);
      return `${(ts * 100).toFixed(1)}% true shooting (counts threes and free throws)${r ? `, ${r}` : ""}`;
    }
    case "Playmaking": return v("ast") != null ? `${fmt1(v("ast")!)} assists per game` : null;
    case "Rebounding": return v("trb") != null ? `${fmt1(v("trb")!)} rebounds per game` : null;
    case "Defensive Activity": return v("stl") != null && v("blk") != null ? `${fmt1(v("stl")!)} steals and ${fmt1(v("blk")!)} blocks per game` : null;
    case "Rim Pressure": {
      const parts: string[] = [];
      if (v("rim") != null) parts.push(`${pct(v("rim")!)} of his shots come within 3 feet of the rim`);
      if (v("ftr") != null) {
        const r = rankWords(st.ftr);
        parts.push(`${fmt1(v("ftr")! * 10)} free-throw attempts per 10 shots${r ? `, ${r}` : ""}`);
      }
      return parts.length ? parts.join("; ") : null;
    }
    case "Perimeter Profile": return v("three") != null ? `${pct(v("three")!)} of his shots are threes` : null;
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
  details: FanDetail[];
  balanced: { closest: string } | null;
  explanation: ArchetypeExplanation;
}

/** The archetype in fan terms for one season. `explain` is the player's career_explain file (null = no numbers). */
export function fanArchetype(rec: PlayerSeasonRecord, explain: CareerExplain | null): FanArchetype {
  const st = explain?.[String(rec.season)] ?? null;
  const ex = explainArchetype(rec.traits, rec.pos_group, rec.archetype);
  const reasons: FanReason[] = [];
  if (ex.rule) {
    for (const c of ex.rule.conds) {
      const v = rec.traits[c.dim] as number;
      const b = band(v);
      const takeaway = c.op === "<" ? BELOW_PHRASE[c.at] : b ? PHRASE[c.dim][b] : null;
      if (takeaway) reasons.push({ dim: c.dim, takeaway, stat: fanStat(rec, c.dim, st) });
    }
  } else {
    // A balanced season: his two strongest dimensions, only if they are above the middle.
    const top = (Object.keys(DIMENSION_DISPLAY_LABEL) as TraitDimension[])
      .filter((d) => rec.traits[d] != null && band(rec.traits[d] as number))
      .sort((a, b) => (rec.traits[b] as number) - (rec.traits[a] as number))
      .slice(0, 2);
    for (const d of top) reasons.push({ dim: d, takeaway: PHRASE[d][band(rec.traits[d] as number)!], stat: fanStat(rec, d, st) });
  }
  const details: FanDetail[] = ex.rule
    ? ex.evidence.map((c) => ({ label: c.label, value: c.value, need: c.need, met: c.met }))
    : ex.nearMisses.map((m) => ({ label: `${m.missed.label} (for ${m.archetype})`, value: m.missed.value, need: m.missed.need, met: false }));
  const near = !ex.rule && ex.reproduced ? ex.nearMisses[0] : undefined;
  return {
    archetype: rec.archetype,
    lead: archetypeLead(rec.archetype, rec.pos_group, rec.traits),
    reasons,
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
