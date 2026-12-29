/**
 * Season Shooting DNA (Phase C, owner-approved Dec 15, 2026): Shot Patterns, Shooting Identity and Shooting Evolution.
 *
 * The matches and percentiles are precomputed by scripts/build_shot_patterns.py with the method frozen in Phase B (actual
 * shot locations plus shot volume). This module only reads them and turns them into plain sentences; it never ranks or
 * scores seasons itself. Shot selection, shot volume, accuracy and overall style stay separate: accuracy is never part of
 * a match, and nothing here says two players play alike.
 *
 * Zones shown to fans are the site's court zones (rim 0-3 ft, short 3-10 ft, mid 10-16 ft, long two, corner three,
 * above-the-break three, deep three 30+ ft), the same everywhere on COURT DNA.
 */
import { BASKET } from "./courtGeometry";
import { CORNER_Y_MAX, MIN_COMPARE_FGA, MIN_ZONE_FGA, UNUSUAL } from "./shootingDna";
import type { Shot } from "./shotLocations";
import { surname } from "./names";

export const ZONE_KEYS = ["rim", "short", "mid", "long2", "corner3", "ab3", "deep3"] as const;
export type Zone7 = (typeof ZONE_KEYS)[number];
export const ZONE_LABEL: Record<Zone7, string> = {
  rim: "At the rim (0–3 ft)",
  short: "Close range (3–10 ft)",
  mid: "Mid-range (10–16 ft)",
  long2: "Long two (16 ft to the 3-point line)",
  corner3: "Corner three",
  ab3: "Above-the-break three",
  deep3: "Deep three (30+ ft)",
};
/** "took X% of his shots ___" */
const ZONE_PHRASE: Record<Zone7, string> = {
  rim: "at the rim (0–3 ft)",
  short: "from close range (3–10 ft)",
  mid: "from mid-range (10–16 ft)",
  long2: "as long twos",
  corner3: "as corner threes",
  ab3: "as above-the-break threes",
  deep3: "as deep threes (30+ ft)",
};

/** Qualified season (500+ minutes, 20+ games) and this many located shots, as for every Shooting DNA comparison. */
export const MATCH_MIN_FGA = MIN_COMPARE_FGA;

/** Provisional bands (Phase B; kept until further calibration, owner Dec 15). */
export const PATTERN_BANDS = [
  { min: 90, label: "Very similar shot pattern" },
  { min: 75, label: "Similar shot pattern" },
  { min: 50, label: "Loosely similar shot pattern" },
] as const;
export const NO_CLOSE = "No close shooting-pattern match";
export const NO_CLOSE_LONG = "No close shooting-pattern match among qualified seasons in COURT DNA";
export function patternBand(pct: number): string | null {
  return PATTERN_BANDS.find((b) => pct >= b.min)?.label ?? null;
}
export const isCloseMatch = (pct: number) => pct >= PATTERN_BANDS[PATTERN_BANDS.length - 1].min;

export interface PatternProfile {
  id: string;
  season: number;
  name: string;
  team: string;
  stints: string[];
  n: number;
  per36: number;
  /** attempts and makes per site zone (ZONE_KEYS order) */
  z: number[];
  m: number[];
  unast2: number | null;
  league: number[];
  pct?: number;
}
/** Shooting Identity measure: [value, players below, players above, players in the group]. */
export type Rank = [number, number, number, number] | null;
export type IdentityKey = "per36" | "three" | "midall" | "deep_of3" | "corner_of3" | "unast2" | `z_${Zone7}`;
export interface PatternFile {
  v: number;
  season: number;
  player: PatternProfile;
  pct: number;
  matches: PatternProfile[];
  identity: Record<IdentityKey, Rank>;
  cohort: number;
}

/** A multi-team season shows his last team (logo and colours), as elsewhere for traded players. */
export function displayTeam(p: Pick<PatternProfile, "team" | "stints">): string {
  return /^\dTM$/.test(p.team) && p.stints.length ? p.stints[p.stints.length - 1] : p.team;
}

/** Whole percent; under 1% keeps one decimal so a real share never reads as 0%. */
const pc = (v: number) => (v > 0 && v < 0.005 ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`);
const ZONE_AT: Record<Zone7, string> = {
  rim: "at the rim", short: "from close range", mid: "from mid-range", long2: "on long twos", corner3: "on corner threes", ab3: "above the break", deep3: "on deep threes",
};
const share = (p: PatternProfile, i: number) => (p.n ? p.z[i] / p.n : 0);

/** A zone gap is worth naming from this many points of their shots. */
export const DIFFER_MIN = 0.03;

export interface MatchExplanation {
  match: string[];
  differ: string[];
  volume: string;
}

/**
 * Why two shot patterns match and where they differ, from the two seasons' own zone counts and their own leagues:
 * shared tendencies (both at least 1.3x their league's share, 5%+ of their shots), the two biggest zone gaps (3+ points),
 * and
 * shot volume (similar within 10%).
 */
export function explainMatch(a: PatternProfile, b: PatternProfile): MatchExplanation {
  const A = surname(a.name), B = surname(b.name);
  const same = A === B;
  const an = same ? `${A} ${seasonShort(a.season)}` : A;
  const bn = same ? `${B} ${seasonShort(b.season)}` : B;
  const match: string[] = [];
  const shared = ZONE_KEYS.map((k, i) => ({ k, i, ra: share(a, i) / a.league[i], rb: share(b, i) / b.league[i] }))
    .filter((x) => x.ra >= 1.3 && x.rb >= 1.3 && share(a, x.i) >= 0.05 && share(b, x.i) >= 0.05)
    .sort((x, y) => Math.min(y.ra, y.rb) - Math.min(x.ra, x.rb))
    .slice(0, 2);
  for (const x of shared) {
    const la = a.league[x.i], lb = b.league[x.i];
    const league = Math.round(la * 100) === Math.round(lb * 100) ? `the league took ${pc(la)}` : `their leagues took ${pc(la)} and ${pc(lb)}`;
    match.push(`Both took far more of their shots ${ZONE_PHRASE[x.k]} than most players: ${pc(share(a, x.i))} and ${pc(share(b, x.i))}, when ${league}.`);
  }
  let used = shared.map((x) => x.i);
  if (!shared.length) {
    const i = a.z.indexOf(Math.max(...a.z));
    const j = b.z.indexOf(Math.max(...b.z));
    if (i === j) {
      // "Most of their shots" only when it is a majority for both (owner, Dec 17: 31% and 32% is their most common area).
      match.push(share(a, i) > 0.5 && share(b, i) > 0.5
        ? `Both took most of their shots ${ZONE_PHRASE[ZONE_KEYS[i]]}: ${pc(share(a, i))} and ${pc(share(b, i))}.`
        : `Their most common shot area was the same, ${ZONE_PHRASE[ZONE_KEYS[i]]}: ${pc(share(a, i))} and ${pc(share(b, i))}.`);
      used = [i];
    } else match.push("Their shots spread across the court in a similar way, with no single area standing out for both.");
  }
  // With room for a second line: up to two more zones where both shares are within 2 points, to show the overall fit.
  const near = ZONE_KEYS.map((k, i) => ({ k, i, d: Math.abs(share(a, i) - share(b, i)) }))
    .filter((x) => !used.includes(x.i) && x.d <= 0.02 && share(a, x.i) >= 0.08)
    .slice(0, 2);
  if (near.length && match.length < 2)
    match.push(`Similar shares ${near.map((x) => `${ZONE_AT[x.k]} (${pc(share(a, x.i))} and ${pc(share(b, x.i))})`).join(" and ")}.`);

  const differ: string[] = [];
  const gaps = ZONE_KEYS.map((k, i) => ({ k, i, d: share(b, i) - share(a, i) })).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  for (const g of gaps.slice(0, 2)) {
    if (Math.abs(g.d) < DIFFER_MIN) break;
    const more = g.d > 0 ? bn : an, less = g.d > 0 ? an : bn;
    const hi = Math.max(share(a, g.i), share(b, g.i)), lo = Math.min(share(a, g.i), share(b, g.i));
    differ.push(`${more} took more of his shots ${ZONE_PHRASE[g.k]}: ${pc(hi)} to ${less}'s ${pc(lo)}.`);
  }
  // No gap of 3+ points: still name the biggest one as small, so this agrees with the homepage's "slightly more" card
  // (owner, Dec 17: Tatum 24.8% vs Irving 22.4% at the rim shows as 25% and 22% but is a 2.4-point gap).
  if (!differ.length) {
    const g = gaps[0];
    const more = g.d > 0 ? bn : an, less = g.d > 0 ? an : bn;
    const hi = Math.max(share(a, g.i), share(b, g.i)), lo = Math.min(share(a, g.i), share(b, g.i));
    // One decimal here (owner, Dec 28): whole percents read 25% vs 22%, which looks like 3 points beside "under 3".
    const p1 = (v: number) => `${(v * 100).toFixed(1)}%`;
    differ.push(`The biggest gap is small: ${more} took slightly more of his shots ${ZONE_PHRASE[g.k]}, ${p1(hi)} to ${less}'s ${p1(lo)} (${((hi - lo) * 100).toFixed(1)} points).`);
  }

  const r = b.per36 / a.per36;
  const volume = r >= 1.1 || r <= 1 / 1.1
    ? `${r > 1 ? bn : an} shot more often: ${Math.max(a.per36, b.per36).toFixed(1)} shots per 36 minutes to ${r > 1 ? an : bn}'s ${Math.min(a.per36, b.per36).toFixed(1)}.`
    : a.per36.toFixed(1) === b.per36.toFixed(1)
      ? `Same volume: ${a.per36.toFixed(1)} shots per 36 minutes each.`
      : `Similar volume: ${a.per36.toFixed(1)} and ${b.per36.toFixed(1)} shots per 36 minutes.`;
  return { match, differ, volume };
}

export function seasonShort(season: number): string {
  return `${season - 1}-${String(season).slice(2)}`;
}

/** Accuracy (separate from the match): zones where both took MIN_ZONE_FGA+ attempts. */
/** One plain explanation of the above-the-break zone, used wherever it is shown (owner, Dec 28). */
export const AB3_NOTE = "Above-the-break threes: threes from outside the corners, under 30 ft. Deep threes (30+ ft) are counted separately.";

/** A shared bar scale: at least `floor`, else the largest share shown rounded up to the next 10%, so no bar is cut off. */
export const zoneScaleMax = (shares: number[], floor: number) => Math.max(floor, Math.ceil(Math.max(0, ...shares) * 10) / 10);

export function accuracyRows(a: PatternProfile, b: PatternProfile): { zone: Zone7; a: number; b: number; na: number; nb: number }[] {
  return ZONE_KEYS.map((zone, i) => ({ zone, i }))
    .filter(({ i }) => a.z[i] >= MIN_ZONE_FGA && b.z[i] >= MIN_ZONE_FGA)
    .map(({ zone, i }) => ({ zone, a: a.m[i] / a.z[i], b: b.m[i] / b.z[i], na: a.z[i], nb: b.z[i] }));
}

/* ------------------------------------------------------------------ Shooting Identity */

export interface IdentityFact {
  key: IdentityKey;
  figure: string;
  caption: string;
  /** the caption in two parts, for cards: what the number is, and how it compares with the season's group */
  what: string;
  vs: string;
  /** how far toward either end of the season's group, 0.5-1 */
  strength: number;
}

const IDENTITY: { key: IdentityKey; figure: (v: number) => string; high: string; low: string; base: string; group: string }[] = [
  { key: "per36", figure: (v) => v.toFixed(1), high: "shots per 36 minutes", low: "shots per 36 minutes", base: "", group: "volume" },
  { key: "z_ab3", figure: pc, high: "of his shots were above-the-break threes", low: "of his shots were above-the-break threes", base: "", group: "three" },
  { key: "z_corner3", figure: pc, high: "of his shots were corner threes", low: "of his shots were corner threes", base: "", group: "three" },
  { key: "three", figure: pc, high: "of his shots were threes", low: "of his shots were threes", base: "", group: "three" },
  { key: "deep_of3", figure: pc, high: "of his threes came from 30+ ft", low: "of his threes came from 30+ ft", base: " (end-of-period heaves included)", group: "deep" },
  { key: "midall", figure: pc, high: "of his shots came from mid-range (10 ft to the line)", low: "of his shots came from mid-range (10 ft to the line)", base: "", group: "mid" },
  { key: "z_long2", figure: pc, high: "of his shots were long twos", low: "of his shots were long twos", base: "", group: "mid" },
  { key: "z_rim", figure: pc, high: "of his shots came at the rim (0–3 ft)", low: "of his shots came at the rim (0–3 ft)", base: "", group: "close" },
  { key: "z_short", figure: pc, high: "of his shots came from close range (3–10 ft)", low: "of his shots came from close range (3–10 ft)", base: "", group: "close" },
  { key: "unast2", figure: pc, high: "of his made twos were unassisted", low: "of his made twos were unassisted", base: " (Basketball-Reference)", group: "creation" },
];

/** Threes needed before his deep-three share of threes is offered as part of his identity (heaves dilute fewer). */
export const DEEP_MIN_THREES = 200;

/**
 * "more than 93% of players that season" / "the most of any player that season". The group (players with 300+ located
 * shots that season) is named once beside the facts, not in every line.
 */
function rankWords(r: NonNullable<Rank>, high: boolean, kind: "share" | "count"): string {
  const [, below, above, n] = r;
  if (high && above === 0) return kind === "count" ? "the most of any player that season" : "the highest share of any player that season";
  if (!high && below === 0) return kind === "count" ? "the fewest of any player that season" : "the lowest share of any player that season";
  const p = Math.floor((100 * (high ? below : above)) / n);
  return `${high ? "more" : "fewer"} than ${p}% of players that season`;
}

/** The season-extreme headline for a measure that can lead Shooting Identity (plain words, no ability claim). */
const LEAD_TITLE: Partial<Record<IdentityKey, string>> = {
  per36: "He led the season in shot volume",
  three: "He led the season in three-point share",
  z_ab3: "He led the season in above-the-break threes",
  z_corner3: "He led the season in corner-three share",
  midall: "He led the season in mid-range share",
  z_long2: "He led the season in long-two share",
  z_rim: "He led the season in shots at the rim",
  z_short: "He led the season in close-range share",
  unast2: "He led the season in unassisted twos",
};

export interface IdentityLead { key: IdentityKey; kicker: string; title: string; figure: string; caption: string; context: string }

/**
 * Which identity measure, if any, leads Shooting Identity (owner, Dec 29, approved): a season extreme outranks the
 * shot-mix and accuracy notes, because "the most of any player" is the clearest discovery there is. Only the existing
 * season ranks, and only when it is (1) the single highest value among the season's 300+ shot players, with no tie,
 * (2) the high end (what he did, not what he avoided: a 0% share can be shared by dozens), and (3) a measure with a plain
 * headline (end-of-period heaves keep deep threes out). Volume first, then shares in the existing order.
 */
export function identityLead(f: Pick<PatternFile, "identity" | "player" | "cohort">, seasonLbl: string): IdentityLead | null {
  for (const d of IDENTITY) {
    const title = LEAD_TITLE[d.key];
    const r = f.identity[d.key];
    if (!title || !r || r[3] < 50) continue;
    const [v, below, above, n] = r;
    if (above !== 0 || below !== n - 1) continue;
    return { key: d.key, kicker: `Unusual for ${seasonLbl}`, title, figure: d.figure(v), caption: d.high, context: `The ${d.key === "per36" ? "most" : "highest share"} among the ${n} players with ${MATCH_MIN_FGA}+ recorded shots in ${seasonLbl}.` };
  }
  return null;
}

/**
 * What made his shooting unusual against his own season (three-tier evidence, as elsewhere on COURT DNA): measures at or
 * beyond the 90th / 10th percentile of the season's 300+ shot players, most extreme first, at most one per kind of shot
 * and four in all. With none, the closest to the edge at 75+ are offered as tendencies, then nothing (the shot mix speaks).
 */
export function identityFacts(f: Pick<PatternFile, "identity" | "player">, max = 4): { facts: IdentityFact[]; tier: "standout" | "tendency" | "none" } {
  const all = IDENTITY.flatMap((d) => {
    const r = f.identity[d.key];
    if (!r || r[3] < 20) return [];
    // Deep threes include end-of-period heaves: only a real volume of threes makes the share say something about him.
    if (d.key === "deep_of3" && f.player.z[4] + f.player.z[5] + f.player.z[6] < DEEP_MIN_THREES) return [];
    const [v, below, above, n] = r;
    const high = below >= above;
    const strength = (high ? below : above) / n;
    const vs = rankWords(r, high, d.key === "per36" ? "count" : "share");
    const caption = `${high ? d.high : d.low}, ${vs}${d.base}`;
    return [{ key: d.key, group: d.group, figure: d.figure(v), caption, what: `${high ? d.high : d.low}${d.key === "unast2" ? "" : d.base}`, vs, strength, high }];
  }).sort((x, y) => y.strength - x.strength);
  const pick = (min: number) => {
    const used = new Set<string>();
    const out: IdentityFact[] = [];
    for (const x of all) {
      if (x.strength < min || used.has(x.group)) continue;
      used.add(x.group);
      out.push({ key: x.key, figure: x.figure, caption: x.caption, what: x.what, vs: x.vs, strength: x.strength });
      if (out.length >= max) break;
    }
    return out;
  };
  const standout = pick(UNUSUAL / 100);
  if (standout.length) return { facts: standout, tier: "standout" };
  const tend = pick(0.75).slice(0, 2);
  return tend.length ? { facts: tend, tier: "tendency" } : { facts: [], tier: "none" };
}

/* ------------------------------------------------------------------ Shooting Evolution */

export interface EvolutionSeason {
  season: number;
  team: string;
  g: number;
  mp?: number;
  q?: boolean;
  n: number | null;
  z?: number[];
  status?: string;
  match?: boolean;
  basic?: boolean;
  /** season in progress (2026-27): games through this date */
  live?: { through: string };
}
export interface EvolutionFile {
  v: number;
  id: string;
  name: string;
  seasons: EvolutionSeason[];
  league: Record<string, number[]>;
}

export const EVOLUTION_METRICS = [
  { key: "three", label: "Three-point shots", short: "Threes", noun: "three-point share" },
  { key: "rim", label: "At the rim (0–3 ft)", short: "Rim", noun: "share of shots at the rim" },
  { key: "short", label: "Close range (3–10 ft)", short: "Close", noun: "share of close-range shots (3–10 ft)" },
  { key: "mid", label: "Mid-range (10–16 ft)", short: "Mid", noun: "share of mid-range shots (10–16 ft)" },
  { key: "long2", label: "Long twos", short: "Long 2", noun: "share of long twos" },
  { key: "corner3", label: "Corner threes", short: "Corner", noun: "share of corner threes" },
  { key: "ab3", label: "Above-the-break threes", short: "Above break", noun: "share of above-the-break threes" },
  { key: "deep3", label: "Deep threes (30+ ft)", short: "Deep", noun: "share of deep threes (30+ ft)" },
  { key: "per36", label: "Shots per 36 minutes", short: "Per 36", noun: "shots per 36 minutes" },
] as const;
export type EvolutionMetric = (typeof EVOLUTION_METRICS)[number]["key"];

/** Fewer located shots than this (or an unqualified season): shown, labelled, but not used to call a change. */
export const EVOLUTION_MIN_FGA = 100;
/** A change is named when it is at least this large and this many standard errors (both seasons' sampling noise). */
export const CHANGE_MIN_SHARE = 0.05;
export const CHANGE_MIN_PER36 = 2;
export const CHANGE_Z = 3;

export interface EvolutionPoint {
  season: number;
  team: string;
  g: number;
  q?: boolean;
  value: number | null;
  /** 95% sampling range */
  lo: number | null;
  hi: number | null;
  n: number | null;
  league: number | null;
  note: "ok" | "few" | "basic" | "none";
  live?: { through: string };
}

function metricCount(z: number[], key: EvolutionMetric): number {
  if (key === "three") return z[4] + z[5] + z[6];
  return z[ZONE_KEYS.indexOf(key as Zone7)];
}

export function evolutionSeries(f: EvolutionFile, key: EvolutionMetric): EvolutionPoint[] {
  return f.seasons.map((s) => {
    const base = { season: s.season, team: s.team, g: s.g, q: s.q, n: s.n, live: s.live };
    if (s.basic || s.n == null || !s.z) return { ...base, value: null, lo: null, hi: null, league: null, note: s.basic ? "basic" : "none" } as EvolutionPoint;
    const n = s.n;
    const lg = f.league[String(s.season)];
    // Limited: too few located shots, or not a qualified season (under 500 minutes or 20 games). Shown faint and named,
    // never used to call a change.
    const note = n < EVOLUTION_MIN_FGA || s.q === false ? "few" : "ok";
    if (key === "per36") {
      if (!s.mp) return { ...base, value: null, lo: null, hi: null, league: null, note: "none" };
      const v = (n * 36) / s.mp, se = (Math.sqrt(n) * 36) / s.mp;
      return { ...base, value: v, lo: Math.max(0, v - 1.96 * se), hi: v + 1.96 * se, league: null, note };
    }
    const c = metricCount(s.z, key);
    const p = n ? c / n : 0;
    const se = Math.sqrt(Math.max(p * (1 - p), 0.25 / n) / n);
    const league = lg ? (key === "three" ? lg[4] + lg[5] + lg[6] : lg[ZONE_KEYS.indexOf(key as Zone7)]) : null;
    return { ...base, value: p, lo: Math.max(0, p - 1.96 * se), hi: Math.min(1, p + 1.96 * se), league, note };
  });
}

export interface EvolutionChange {
  from: EvolutionPoint;
  to: EvolutionPoint;
  diff: number;
  z: number;
  text: string;
}

/**
 * Changes larger than both seasons' sampling noise: consecutive seasons with data (gaps allowed, said), each with
 * EVOLUTION_MIN_FGA+ located shots, at least CHANGE_MIN_* apart and CHANGE_Z standard errors. Largest first.
 */
export function evolutionChanges(points: EvolutionPoint[], key: EvolutionMetric, max = 3): EvolutionChange[] {
  const ok = points.filter((p) => p.note === "ok" && p.value != null);
  const meta = EVOLUTION_METRICS.find((m) => m.key === key)!;
  const out: EvolutionChange[] = [];
  for (let i = 1; i < ok.length; i++) {
    const a = ok[i - 1], b = ok[i];
    const sa = (a.hi! - a.lo!) / 3.92, sb = (b.hi! - b.lo!) / 3.92;
    const diff = b.value! - a.value!;
    const z = Math.abs(diff) / Math.sqrt(sa * sa + sb * sb);
    const big = key === "per36" ? Math.abs(diff) >= CHANGE_MIN_PER36 : Math.abs(diff) >= CHANGE_MIN_SHARE;
    if (!big || z < CHANGE_Z) continue;
    const fmt = (v: number) => (key === "per36" ? v.toFixed(1) : pc(v));
    const gap = b.season - a.season > 1 ? ` (no qualifying season in between)` : "";
    const unit = key === "per36" ? "" : " of his shots";
    const text = `${seasonShort(a.season)} to ${seasonShort(b.season)}${b.live ? " so far" : ""}: his ${meta.noun} ${diff > 0 ? "rose" : "fell"} from ${fmt(a.value!)} to ${fmt(b.value!)}${unit}${gap}.`;
    out.push({ from: a, to: b, diff, z, text });
  }
  return out.sort((x, y) => Math.abs(y.diff) - Math.abs(x.diff)).slice(0, max);
}

/** Zone counts (ZONE_KEYS order) from decoded shots, with the site's corner rule. */
export function zoneCounts7(shots: readonly Shot[]): { z: number[]; m: number[] } {
  const z = [0, 0, 0, 0, 0, 0, 0], m = [0, 0, 0, 0, 0, 0, 0];
  for (const s of shots) {
    const i = zoneIndex(s);
    z[i]++;
    if (s.made) m[i]++;
  }
  return { z, m };
}
export function zoneIndex(s: Pick<Shot, "zone" | "sy">): number {
  switch (s.zone) {
    case "x0_3": return 0;
    case "x3_10": return 1;
    case "x10_16": return 2;
    case "x16_3p": return 3;
    case "x3d": return 6;
    default: return s.sy - BASKET.y <= CORNER_Y_MAX ? 4 : 5;
  }
}

export { surname };
