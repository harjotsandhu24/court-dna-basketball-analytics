/**
 * Career Explorer's timeline model (Phase 2 review): every season he played, the season scoring baseline, and why the
 * selected season's archetype is what it is. Only stored numbers; nothing estimated.
 */
import { ARCHETYPE_RULES, explainArchetype, shownAgainst, type CondResult } from "./archetypeRules";
import { DIMENSION_DISPLAY_LABEL } from "./courtPrint";
import type { TraitDimension } from "./config";
import type { BasicSeason, PlayerSeasonRecord, SeasonBenchmarks } from "./types";

export interface TimelineSeason {
  season: number;
  season_label: string;
  team: string | null;
  pts: number | null;
  /** Analytics record (profile, Playing Style, archetype); null for a basic-only season. */
  rec: PlayerSeasonRecord | null;
  /** Box-score-only season under the 250-minute floor, or the season in progress (per-game box score, see `live`). */
  basic: BasicSeason | null;
  smallSample: boolean;
  /** The season in progress (owner, Dec 15, 2026: Phase A): per-game numbers so far, never compared as totals. */
  live?: { through: string | null; g: number };
}

/** Full records plus seasons played under the analytics floor, oldest first. A season is never listed twice. */
export function buildTimeline(records: PlayerSeasonRecord[], basic: BasicSeason[]): TimelineSeason[] {
  const have = new Set(records.map((r) => r.season));
  const rows: TimelineSeason[] = [
    ...records.map((r) => ({ season: r.season, season_label: r.season_label, team: r.team, pts: r.basic.pts, rec: r, basic: null, smallSample: !!r.small_sample })),
    ...basic.filter((b) => !have.has(b.season)).map((b) => ({ season: b.season, season_label: b.season_label, team: b.team, pts: b.basic.pts, rec: null, basic: b, smallSample: false })),
  ];
  return rows.sort((a, b) => a.season - b.season);
}

export interface Baseline {
  ppg: number;
  n: number;
  rule: string;
}
export function baselineFor(bm: SeasonBenchmarks | null, season: number): Baseline | null {
  const b = bm?.[String(season)];
  return b ? { ppg: b.mean_ppg, n: b.n, rule: b.rule } : null;
}

/** "+21.3 PPG above" / "1.6 PPG below" / "level with". */
export function vsBaseline(pts: number, base: number): { diff: number; words: string } {
  const diff = Math.round((pts - base) * 10) / 10;
  if (diff === 0) return { diff, words: "level with" };
  return { diff, words: `${Math.abs(diff).toFixed(1)} ${diff > 0 ? "above" : "below"}` };
}

export interface ArchetypeContext {
  fromLabel: string;
  fromArchetype: string;
  same: boolean;
  /** What changed in the rule's inputs, when the label changed (empty if it can't be pinned to the rule inputs). */
  reasons: string[];
}

const ruleFor = (archetype: string, group: string) => ARCHETYPE_RULES.find((r) => r.archetype === archetype && (!r.groups || r.groups.includes(group as "Guard")));
const condText = (dim: TraitDimension, from: number, to: number, c: CondResult) => `${DIMENSION_DISPLAY_LABEL[dim]} ${from}th → ${to}th (the rule needs ${c.need})`;

/** How this season's archetype relates to his previous analytics season: same, or which rule input moved. */
export function archetypeContext(prev: PlayerSeasonRecord | null, cur: PlayerSeasonRecord): ArchetypeContext | null {
  if (!prev) return null;
  // Compared and named as shown: an Interior Scorer and a Scoring Big are different roles (display only).
  const now = explainArchetype(cur.traits, cur.pos_group, cur.archetype);
  const before = explainArchetype(prev.traits, prev.pos_group, prev.archetype);
  const same = before.display === now.display;
  const ctx: ArchetypeContext = { fromLabel: prev.season_label, fromArchetype: before.display, same, reasons: [] };
  if (same) return ctx;
  if (prev.pos_group !== cur.pos_group) ctx.reasons.push(`Listed as a ${cur.pos_group.toLowerCase()} this season (a ${prev.pos_group.toLowerCase()} in ${prev.season_label}), which changes the rules that apply.`);
  // Up: conditions of this season's rule that weren't met last time.
  for (const c of now.evidence) {
    const was = prev.traits[c.dim];
    const rule = now.rule!.conds.find((x) => x.dim === c.dim)!;
    if (was == null || !Number.isFinite(was)) continue;
    const metBefore = rule.op === ">=" ? was >= rule.at : was < rule.at;
    if (!metBefore) ctx.reasons.push(condText(c.dim, shownAgainst(was, rule.at), c.value, c));
  }
  // Down: if nothing in the new rule moved, the old rule must have stopped holding (rules are checked in order).
  if (!ctx.reasons.length && before.rule) {
    const oldRule = before.rule ?? ruleFor(prev.archetype, cur.pos_group);
    for (const cond of oldRule.conds) {
      const v = cur.traits[cond.dim];
      const was = prev.traits[cond.dim];
      if (v == null || was == null || !Number.isFinite(v) || !Number.isFinite(was)) continue;
      const holdsNow = cond.op === ">=" ? v >= cond.at : v < cond.at;
      if (!holdsNow) {
        const need = cond.op === ">=" ? `${cond.at}th or higher` : `below the ${cond.at}th`;
        ctx.reasons.push(`${DIMENSION_DISPLAY_LABEL[cond.dim]} ${shownAgainst(was, cond.at)}th \u2192 ${shownAgainst(v, cond.at)}th, so ${before.display} (needs ${need}) no longer applies`);
      }
    }
  }
  return ctx;
}
