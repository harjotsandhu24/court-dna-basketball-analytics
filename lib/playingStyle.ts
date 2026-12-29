/**
 * Playing Style, explained without changing a number (Phase 2).
 *
 * What the seven values are (analysis/step3_features_traits.py, analysis/config.py TRAIT_DIMENSIONS): for each
 * dimension, the player's standardized stats are averaged into one composite, and the value is his PERCENTILE RANK
 * against that season's qualified players (500+ minutes and 20+ games): the share of them whose composite is at or
 * below his, 0-100. So 50 is the middle qualified player of that season (a median, not an average), 90 means he is at
 * or above 90% of them. Players under 500 minutes are placed on the same scale but aren't part of the group.
 *
 * Higher means "more of this", not "better": a low Three-Point Style is a player who rarely shoots from deep.
 */
import { displayArchetype } from "./archetypeRules";
import type { TraitDimension } from "./config";
import { DIMENSION_DISPLAY_LABEL, traitTagLabel } from "./courtPrint";
import { fmt1 } from "./format";
import type { PlayerSeasonRecord } from "./types";

/** Display order: the scoring trio first, then the rest of the game. */
export const STYLE_ORDER: TraitDimension[] = ["Scoring", "Efficiency", "Playmaking", "Rebounding", "Defensive Activity", "Rim Pressure", "Perimeter Profile"];

/** One line per dimension: what goes into it, in plain basketball terms (from analysis/config.py). */
export const STYLE_MEANS: Record<TraitDimension, string> = {
  Scoring: "How much he scores and how much of the offense runs through him (points per 100 possessions, usage).",
  Efficiency: "Points per shot, counting threes and free throws (true shooting).",
  Playmaking: "How often he sets up teammates (assist rate), with a small credit for avoiding turnovers.",
  Rebounding: "The share of available rebounds he grabs.",
  "Defensive Activity": "How often he gets steals and blocks. It doesn't capture all of defense.",
  "Rim Pressure": "How often he shoots at the rim and gets to the line. How often, not how well.",
  "Perimeter Profile": "How much of his game is threes and long shots. Volume, not accuracy.",
};

/** A few words under each name, so the seven rows can be scanned without opening the definitions. */
export const STYLE_SHORT: Record<TraitDimension, string> = {
  Scoring: "Scoring volume and usage",
  Efficiency: "Points per shot",
  Playmaking: "Setting up teammates",
  Rebounding: "Share of rebounds",
  "Defensive Activity": "Steal and block rate",
  "Rim Pressure": "Rim shots and free throws",
  "Perimeter Profile": "How often he shoots threes",
};

/** The group every value is ranked against. */
export const STYLE_REFERENCE = "that season’s rotation players (500+ minutes, 20+ games)";

export interface StyleBand {
  /** Shown only for the distinctive bands (top or bottom 25%). Between the 26th and 74th the number speaks for itself:
   *  "Above middle" / "Near middle" / "Below middle" added no context (owner, Dec 21). */
  label: string | null;
  /** 0 = lowest band .. 6 = highest, for styling and tests. */
  level: number;
}

/** A plain-words band for a percentile (applied to the whole number shown, so the band and the number agree). Neutral wording: high is "more of it", not "better". */
export function styleBand(v: number): StyleBand {
  if (v >= 90) return { label: "Top 10%", level: 6 };
  if (v >= 75) return { label: "Top 25%", level: 5 };
  if (v > 60) return { label: null, level: 4 };
  if (v >= 40) return { label: null, level: 3 };
  if (v > 25) return { label: null, level: 2 };
  if (v > 10) return { label: "Bottom 25%", level: 1 };
  return { label: "Bottom 10%", level: 0 };
}

export interface StyleRow {
  dim: TraitDimension;
  label: string;
  short: string;
  means: string;
  /** The stored percentile, unrounded (null when the stat is unavailable). */
  value: number | null;
  /** What's shown: the percentile rounded to a whole number. */
  shown: number | null;
  band: StyleBand | null;
}

export function styleRows(traits: Record<string, number | null | undefined>): StyleRow[] {
  return STYLE_ORDER.map((dim) => {
    const raw = traits[dim];
    const value = raw == null || !Number.isFinite(raw) ? null : Math.max(0, Math.min(100, raw));
    return { dim, label: DIMENSION_DISPLAY_LABEL[dim], short: STYLE_SHORT[dim], means: STYLE_MEANS[dim], value, shown: value == null ? null : Math.round(value), band: value == null ? null : styleBand(Math.round(value)) };
  });
}

/** "97th" (and "100th", "1st", "22nd", "13th"). */
export function ordinal(n: number): string {
  const r100 = n % 100;
  if (r100 >= 11 && r100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

/** The season in a few words, from its archetype and its top trait tags (both derived from the same percentiles). */
export function seasonSummary(r: Pick<PlayerSeasonRecord, "archetype" | "trait_tags"> & Partial<Pick<PlayerSeasonRecord, "player_id" | "season" | "traits" | "pos_group">>): string {
  const name = r.player_id && r.season ? displayArchetype({ ...r, player_id: r.player_id, season: r.season }) : r.archetype;
  const tags = (r.trait_tags ?? []).map((t) => traitTagLabel(t).toLowerCase());
  if (!tags.length) return `${name}.`;
  const list = tags.length === 1 ? tags[0] : `${tags.slice(0, -1).join(", ")} and ${tags[tags.length - 1]}`;
  return `${name}: ${list} for that season.`;
}

export interface SeasonChange {
  /** The season compared with: the previous one in his records (which may not be the calendar year before). */
  fromLabel: string;
  /** True when seasons are missing in between (not in the data: injury, retirement, under 250 minutes). */
  gap: boolean;
  ppg: { from: number; to: number } | null;
  team: { from: string; to: string } | null;
  /** Percentile moves of 15+ points, largest first (at most three). */
  moves: { label: string; from: number; to: number }[];
}

/** What changed from his previous season on record. Only differences in the stored data; nothing inferred. */
export function seasonChange(seasons: PlayerSeasonRecord[], i: number): SeasonChange | null {
  if (i <= 0 || i >= seasons.length) return null;
  const prev = seasons[i - 1];
  const cur = seasons[i];
  const moves: SeasonChange["moves"] = [];
  for (const dim of STYLE_ORDER) {
    const a = prev.traits[dim];
    const b = cur.traits[dim];
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (Math.abs(Math.round(b) - Math.round(a)) >= 15) moves.push({ label: DIMENSION_DISPLAY_LABEL[dim], from: Math.round(a), to: Math.round(b) });
  }
  moves.sort((x, y) => Math.abs(y.to - y.from) - Math.abs(x.to - x.from));
  return {
    fromLabel: prev.season_label,
    gap: cur.season - prev.season > 1,
    ppg: prev.basic.pts != null && cur.basic.pts != null ? { from: prev.basic.pts, to: cur.basic.pts } : null,
    team: prev.team && cur.team && prev.team !== cur.team ? { from: prev.team, to: cur.team } : null,
    moves: moves.slice(0, 3),
  };
}

/** "+6.3" / "−1.2" / "no change". */
export function signed(d: number): string {
  const r = Math.round(d * 10) / 10;
  if (r === 0) return "no change";
  return `${r > 0 ? "+" : "−"}${fmt1(Math.abs(r))}`;
}

/** A shared 0-based PPG scale for one player's timeline: round steps, never clipping his best season. */
export function ppgScale(values: (number | null | undefined)[]): { max: number; ticks: number[] } {
  const top = Math.max(0, ...values.map((v) => (v != null && Number.isFinite(v) ? v : 0)));
  const step = [1, 2, 5, 10].find((s) => Math.ceil(top / s) <= 5) ?? 10 * Math.ceil(top / 50);
  const max = Math.max(step, Math.ceil(top / step) * step);
  const ticks: number[] = [];
  for (let t = 0; t <= max + 1e-9; t += step) ticks.push(Math.round(t * 10) / 10);
  return { max, ticks };
}
