/**
 * Shooting DNA (Shot Profiles, V1; owner-approved Dec 14, 2026). A short, plain-English summary of a player-season's
 * located shots: where they come from, what is unusual against the same NBA season, where his field-goal points come
 * from, his corner-three share, and a positive accuracy note only when the evidence clears 2.5 standard errors.
 *
 * Pure functions over the decoded shots (lib/shotLocations), the season benchmark built by
 * scripts/build_shooting_dna_benchmarks.py, and the existing league zone baseline (the same averages the court shows).
 * Nothing here measures defense, shot difficulty or intent, and nothing changes the court, matching or similarity.
 */
import { BASKET } from "./courtGeometry";
import type { Shot, ShotBaseline } from "./shotLocations";
import { BANDS, DEEP_BAND, type ShotZoneKey } from "./shotZones";

/** Located attempts needed for any summary, and for comparisons with other players. */
export const MIN_SUMMARY_FGA = 100;
export const MIN_COMPARE_FGA = 300;
/** Threes needed before his corner share is compared. */
export const MIN_THREES = 50;
/** A zone needs this many attempts before its accuracy can be mentioned. */
export const MIN_ZONE_FGA = 75;
/** Accuracy is mentioned only when it is at least this many standard errors above the league rate for that zone. */
export const ACCURACY_Z = 2.5;
/** Percentile at or beyond which a tendency counts as unusual (and its mirror at the low end). */
export const UNUSUAL = 90;
/** A corner three: recorded at most this many tenths of a foot above the hoop (below the break). Same as the builder. */
export const CORNER_Y_MAX = 92;
/** Located attempts may differ from the season total by at most this share before comparisons are withheld. */
export const MAX_COVERAGE_GAP = 0.02;

export type GroupKey = "close" | "mid" | "three";
export const GROUPS: Record<GroupKey, { label: string; shots: string; points: string; zones: ShotZoneKey[] }> = {
  close: { label: "Within 10 ft", shots: "came within 10 ft of the basket", points: "came within 10 ft of the basket", zones: ["x0_3", "x3_10"] },
  mid: { label: "Mid-range (10 ft to the 3-point line)", shots: "came from mid-range (10 ft to the 3-point line)", points: "came from mid-range (10 ft to the 3-point line)", zones: ["x10_16", "x16_3p"] },
  three: { label: "Three-pointers", shots: "were three-pointers", points: "came from three-pointers", zones: ["x3p", "x3d"] },
};
const GROUP_ORDER: GroupKey[] = ["close", "mid", "three"];

export interface SeasonBenchmark {
  v: number;
  season: number;
  min_fga: number;
  min_threes: number;
  corner_y_max: number;
  players: number;
  corner_players: number;
  close: number[];
  mid: number[];
  three: number[];
  corner: number[];
}

export interface ShootingProfile {
  n: number;
  groups: Record<GroupKey, { attempts: number; makes: number; points: number }>;
  zones: Record<ShotZoneKey, { attempts: number; makes: number }>;
  threes: number;
  corner: number;
  points: number;
}

const ZONE_KEYS: ShotZoneKey[] = ["x0_3", "x3_10", "x10_16", "x16_3p", "x3p", "x3d"];
const groupOf = (z: ShotZoneKey): GroupKey => (z === "x3p" || z === "x3d" ? "three" : z === "x0_3" || z === "x3_10" ? "close" : "mid");

/** Counts from the decoded shots. Every shot lands in exactly one zone and one group; the recorded shot type decides threes. */
export function shootingProfile(shots: readonly Shot[]): ShootingProfile {
  const groups = { close: { attempts: 0, makes: 0, points: 0 }, mid: { attempts: 0, makes: 0, points: 0 }, three: { attempts: 0, makes: 0, points: 0 } };
  const zones = Object.fromEntries(ZONE_KEYS.map((k) => [k, { attempts: 0, makes: 0 }])) as ShootingProfile["zones"];
  let threes = 0, corner = 0;
  for (const s of shots) {
    const g = groups[groupOf(s.zone)];
    g.attempts++;
    zones[s.zone].attempts++;
    if (s.made) { g.makes++; g.points += s.three ? 3 : 2; zones[s.zone].makes++; }
    if (s.three) {
      threes++;
      if (s.sy - BASKET.y <= CORNER_Y_MAX) corner++;
    }
  }
  const points = groups.close.points + groups.mid.points + groups.three.points;
  return { n: shots.length, groups, zones, threes, corner, points };
}

/** Share (0-100) of the sorted values strictly below x, and strictly above x. */
export function rank(sorted: readonly number[], x: number): { below: number; above: number } {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < x) lo = m + 1; else hi = m; }
  const below = lo;
  lo = below; hi = sorted.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] <= x) lo = m + 1; else hi = m; }
  return { below: (100 * below) / sorted.length, above: (100 * (sorted.length - lo)) / sorted.length };
}

export type ObservationKind = "selection" | "scoring" | "threes" | "accuracy";
export interface Observation {
  kind: ObservationKind;
  /** Short label shown before the text ("Shot mix", "Scoring", ...). */
  tag: string;
  text: string;
  /** Court zones this observation is about (for display labels only). */
  zones: ShotZoneKey[];
  /** Display form of the same fact (owner, Dec 15): the figure on its own and the words after it, so a layout can set
   *  the number large without repeating it in the sentence. Same values as `text`. */
  figure?: string;
  caption?: string;
}

/** The headline as structured display data (same values as `headline`), so each kind of insight gets its own layout. */
export type ShootingDnaLead =
  | { type: "accuracy"; zone: ShotZoneKey; zoneLabel: string; player: number; league: number }
  | { type: "share"; figure: string; caption: string; group: GroupKey | null; title?: string; context?: string };

/**
 * The discovery line above an unusual share (owner, Dec 28): plain basketball words for what the existing ranks already
 * show. Only used when the share is unusual for the season (90th percentile or beyond either way); describes where he
 * shoots, never how well or why.
 */
export const TENDENCY_TITLE: Record<GroupKey, { high: string; low: string }> = {
  close: { high: "He does his damage inside", low: "He rarely shoots near the basket" },
  mid: { high: "He lives in the mid-range", low: "He skips the mid-range" },
  three: { high: "He lives beyond the arc", low: "He rarely shoots threes" },
};
export const CORNER_TITLE = { high: "A corner-three shooter", low: "Few of his threes come from the corners" };

export interface ShootingDnaSummary {
  status: "ok" | "limited" | "too_few";
  /** One short sentence: the most interesting supported fact for the season. */
  headline: string;
  /** "Unusual for 2016-17" when the headline is a same-season tendency; the full comparison is in `details`. */
  kicker: string | null;
  /** Structured form of the headline; null when there is no summary. */
  lead: ShootingDnaLead | null;
  /** Up to 3 short rows; none repeats the headline's number. */
  observations: Observation[];
  /** The full comparisons behind the headline and rows (counts, percentiles, league rates), for "How this is calculated". */
  details: string[];
  /** Why some comparisons are not shown (small sample, incomplete locations), for the details section. */
  withheld: string[];
  /** Disclosure when the located attempts don't exactly match the season total. */
  coverageNote: string | null;
  compareGroup: { players: number; cornerPlayers: number; minFga: number; minThrees: number } | null;
}

export interface SummaryInput {
  shots: readonly Shot[];
  seasonLabel: string;
  /** Season FGA and FGM from the box score (the trusted totals the court already compares against). */
  trustedFga: number | null;
  /** Benchmark for the season; null when it couldn't be loaded (comparisons are then withheld). */
  bench: SeasonBenchmark | null;
  /** League zone rates from located shots (shot_baselines.json "shots"), the averages the court tooltip shows. */
  league: ShotBaseline | null;
}

// A small share that isn't zero keeps a decimal (owner, Dec 29: Shaq's 0.1% of threes is not "0%").
export const sharePct = (x: number) => (x > 0 && x < 0.005 ? (x < 0.0005 ? "<0.1%" : `${(x * 100).toFixed(1)}%`) : `${Math.round(x * 100)}%`);
const pct = sharePct;
const fmt = (n: number) => n.toLocaleString("en-US");
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const ZONE_LABEL: Record<ShotZoneKey, string> = Object.fromEntries([...BANDS, DEEP_BAND].map((b) => [b.key, b.label])) as Record<ShotZoneKey, string>;
const ACCURACY_LABEL: Record<ShotZoneKey, string> = {
  x0_3: "at the rim (0–3 ft)", x3_10: "from 3–10 ft", x10_16: "from 10–16 ft", x16_3p: "on long twos (16 ft to the 3-point line)", x3p: "on threes inside 30 ft", x3d: "on threes from 30+ ft",
};

/** "a higher share than 99% of" / "a lower share than 98% of" the same season's players (he is one of them, so never 100%). */
function compare(r: { below: number; above: number }, high: boolean): string {
  const v = Math.min(99, Math.floor(high ? r.below : r.above));
  return `a ${high ? "higher" : "lower"} share than ${v}% of`;
}

export function shootingDnaSummary(input: SummaryInput): ShootingDnaSummary {
  const { shots, seasonLabel, bench, league } = input;
  const p = shootingProfile(shots);
  const withheld: string[] = [];
  const gap = input.trustedFga ? Math.abs(p.n - input.trustedFga) / input.trustedFga : 0;
  const missing = input.trustedFga != null ? input.trustedFga - p.n : 0;
  const coverageNote = input.trustedFga != null && p.n !== input.trustedFga
    ? `Locations are recorded for ${fmt(p.n)} of his ${fmt(input.trustedFga)} field-goal attempts${missing > 0 ? ` (${fmt(missing)} without a location)` : ""}; every share here uses the located attempts.`
    : null;

  if (p.n < MIN_SUMMARY_FGA) {
    return { status: "too_few", lead: null, headline: `Only ${fmt(p.n)} located shots in ${seasonLabel}: too few for a Shooting DNA summary (it needs ${MIN_SUMMARY_FGA}).`, kicker: null, observations: [], details: [], withheld: [], coverageNote, compareGroup: null };
  }

  const share = (g: GroupKey) => p.groups[g].attempts / p.n;
  // Ranked at the benchmark's precision (4 decimals), so his own entry is never counted below him.
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  const canCompare = p.n >= MIN_COMPARE_FGA && !!bench && gap <= MAX_COVERAGE_GAP;
  if (p.n < MIN_COMPARE_FGA) withheld.push(`Comparisons with other players need ${MIN_COMPARE_FGA}+ located shots; he has ${fmt(p.n)}.`);
  else if (gap > MAX_COVERAGE_GAP) withheld.push(`Comparisons and accuracy notes are withheld: ${pct(gap)} of his attempts have no location.`);
  else if (!bench) withheld.push("The season comparison couldn't be loaded.");

  // Unusual tendencies: shares at or beyond the 90th / 10th percentile of the same season's 300+ shot players.
  const unusual = canCompare
    ? GROUP_ORDER.map((g) => {
        const r = rank(bench![g], r4(share(g)));
        const high = r.below >= UNUSUAL, low = r.above >= UNUSUAL;
        return high || low ? { g, high, r, strength: Math.max(r.below, r.above) } : null;
      }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.strength - a.strength)
    : [];
  const vsSeason = `${seasonLabel} players with ${MIN_COMPARE_FGA}+ shots`;

  // Accuracy: the zone furthest above the league rate, only past 2.5 standard errors with 75+ attempts.
  let best: { z: ShotZoneKey; zScore: number; fg: number; lg: number; a: number } | null = null;
  if (canCompare && league?.exact_counts) {
    // Threes from 30+ ft are left out: the league rate there includes end-of-quarter heaves the data can't separate.
    for (const z of ZONE_KEYS.filter((k) => k !== "x3d")) {
      const { attempts: a, makes: m } = p.zones[z];
      const lg = league.zones[z]?.fg_pct;
      if (a < MIN_ZONE_FGA || lg == null || lg <= 0 || lg >= 1) continue;
      const zScore = (m / a - lg) / Math.sqrt((lg * (1 - lg)) / a);
      if (zScore >= ACCURACY_Z && (!best || zScore > best.zScore)) best = { z, zScore, fg: m / a, lg, a };
    }
  } else if (canCompare) {
    withheld.push("Accuracy notes need exact league totals for this season.");
  }

  // Corner threes, only when unusual for the season.
  let cornerFact: { cs: number; high: boolean; r: { below: number; above: number }; strength: number } | null = null;
  if (canCompare && p.threes >= MIN_THREES && bench!.corner.length) {
    const cs = p.corner / p.threes;
    const r = rank(bench!.corner, r4(cs));
    if (r.below >= UNUSUAL || r.above >= UNUSUAL) cornerFact = { cs, high: r.below >= UNUSUAL, r, strength: Math.max(r.below, r.above) };
  } else if (canCompare && p.threes < MIN_THREES) {
    withheld.push(`His corner-three share isn't compared: it needs ${MIN_THREES}+ threes (he has ${fmt(p.threes)}).`);
  }

  // Plain sentences (headline form) and their full comparisons (details form).
  const SHOT_SENTENCE: Record<GroupKey, [string, string]> = {
    close: ["came within 10 ft of the basket", "came within 10 ft of the basket"],
    mid: ["came from mid-range (10 ft to the 3-point line)", "came from mid-range (10 ft to the 3-point line)"],
    three: ["were threes", "were threes"],
  };
  const tendencyShort = (u: (typeof unusual)[number]) => `${u.high ? "" : "Only "}${pct(share(u.g))} of his shots ${SHOT_SENTENCE[u.g][u.high ? 0 : 1]}.`;
  const tendencyDetail = (u: (typeof unusual)[number]) => `${pct(share(u.g))} of his shots ${GROUPS[u.g].shots} (${fmt(p.groups[u.g].attempts)} of ${fmt(p.n)}), ${compare(u.r, u.high)} ${vsSeason}.`;
  const ACC_SENTENCE: Record<ShotZoneKey, string> = {
    x0_3: "of his shots at the rim (0–3 ft)", x3_10: "of his shots from 3–10 ft", x10_16: "of his shots from 10–16 ft", x16_3p: "of his long twos (16 ft to the 3-point line)", x3p: "of his threes from inside 30 feet", x3d: "of his threes from 30+ feet",
  };
  const accHeadline = best ? `He made ${(best.fg * 100).toFixed(1)}% ${ACC_SENTENCE[best.z]}. The league made ${(best.lg * 100).toFixed(1)}%.` : "";
  const accRow = best ? `Made ${(best.fg * 100).toFixed(1)}% ${ACCURACY_LABEL[best.z]} (league ${(best.lg * 100).toFixed(1)}%)` : "";
  const accDetail = best ? `Accuracy: ${fmt(p.zones[best.z].makes)} of ${fmt(best.a)} (${(best.fg * 100).toFixed(1)}%) ${ACCURACY_LABEL[best.z]}; the league made ${(best.lg * 100).toFixed(1)}% from there in ${seasonLabel}. His rate is ${best.zScore.toFixed(1)} standard errors above the league's (the bar is ${ACCURACY_Z}).` : "";
  const cornerShort = cornerFact ? `${cornerFact.high ? "" : "Only "}${pct(cornerFact.cs)} of his threes came from the corners.` : "";
  const cornerRow = cornerFact ? `${cornerFact.high ? "" : "Only "}${pct(cornerFact.cs)} of his threes from the corners` : "";
  const cornerDetail = cornerFact ? `Corner threes: ${fmt(p.corner)} of ${fmt(p.threes)} (${pct(cornerFact.cs)}), ${compare(cornerFact.r, cornerFact.high)} ${seasonLabel} players with ${MIN_THREES}+ threes.` : "";

  // Headline: a same-season tendency at the 95th percentile or beyond comes first; then an accuracy note; then an
  // unusual corner share; then a weaker tendency (90th-94th); otherwise his most common shot area.
  // Which tendency (owner, Dec 28): when he is unusual both ways, the story is what he does, not what he avoids, so an
  // unusually high share leads over an unusually low one (Giannis 2026-27: 71% within 10 ft, not "only 12% threes").
  // Same ranks and thresholds; only the choice between two already-unusual shares changes.
  type Lead = "tendency" | "accuracy" | "corner" | "common";
  const tend = unusual.find((u) => u.high) ?? unusual[0];
  const strong = unusual[0] && unusual[0].strength >= 95;
  const lead: Lead = strong ? "tendency" : best ? "accuracy" : cornerFact && cornerFact.strength >= 95 ? "corner" : tend ? "tendency" : cornerFact ? "corner" : "common";
  const ordered = [...GROUP_ORDER].sort((a, b) => share(b) - share(a));
  const headline =
    lead === "tendency" ? tendencyShort(tend!)
    : lead === "accuracy" ? accHeadline
    : lead === "corner" ? cornerShort
    : `${pct(share(ordered[0]))} of his shots ${SHOT_SENTENCE[ordered[0]][0]}.`;
  const kicker = lead === "tendency" || lead === "corner" ? `Unusual for ${seasonLabel}` : lead === "accuracy" ? `Well above the ${seasonLabel} league rate` : canCompare ? `Nothing unusual in his shot mix for ${seasonLabel}` : null;
  const headGroup = lead === "tendency" ? tend!.g : lead === "common" ? ordered[0] : null;

  const obs: Observation[] = [];
  const short = (g: GroupKey) => (g === "mid" ? "mid-range (10 ft–3-pt line)" : g === "close" ? "within 10 ft" : "threes");
  // An unusual share is marked inside the mix row instead of repeating its number in a row of its own.
  const mark = (g: GroupKey) => { const u = unusual.find((x) => x.g === g); return u ? `, unusually ${u.high ? "high" : "low"}` : ""; };
  // 1. The rest of the shot mix (the headline's group is left out, so its number isn't repeated).
  const mix = ordered.filter((g) => g !== headGroup);
  obs.push({ kind: "selection", tag: headGroup ? "Rest of his shots" : "Shot mix", text: mix.map((g) => `${pct(share(g))} ${short(g)}${mark(g)}`).join(" · "), zones: [] });
  // 2. Where the field-goal points come from (free throws excluded).
  let ptsDetail = "";
  if (p.points > 0) {
    const topPts = [...GROUP_ORDER].sort((a, b) => p.groups[b].points - p.groups[a].points)[0];
    const sp = p.groups[topPts].points / p.points;
    obs.push({ kind: "scoring", tag: "Points", text: `${pct(sp)} of his field-goal points from ${short(topPts)}`, zones: GROUPS[topPts].zones, figure: pct(sp), caption: `of his field-goal points came from ${short(topPts)}` });
    ptsDetail = `Field-goal points: ${fmt(p.groups[topPts].points)} of ${fmt(p.points)} (${pct(sp)}) ${GROUPS[topPts].points}; free throws aren't included.`;
  }
  // 3. One more supported fact that isn't the headline.
  const extras: Observation[] = [];
  if (lead !== "accuracy" && best) extras.push({ kind: "accuracy", tag: "Accuracy", text: accRow, zones: [best.z], figure: `${(best.fg * 100).toFixed(1)}%`, caption: `made ${ACCURACY_LABEL[best.z]} (league ${(best.lg * 100).toFixed(1)}%)` });
  if (lead !== "corner" && cornerFact) extras.push({ kind: "threes", tag: "Threes", text: cornerRow, zones: ["x3p"], figure: pct(cornerFact.cs), caption: "of his three-point attempts came from the corners" });
  if (extras[0]) obs.push(extras[0]);

  const details = [
    ...unusual.map(tendencyDetail),
    ...(best ? [accDetail] : []),
    ...(cornerFact ? [cornerDetail] : []),
    ...(ptsDetail ? [ptsDetail] : []),
    `Shot mix: ${ordered.map((g) => `${pct(share(g))} ${short(g)} (${fmt(p.groups[g].attempts)})`).join(" · ")}, of ${fmt(p.n)} located shots.`,
  ];

  const leadData: ShootingDnaLead =
    lead === "accuracy" && best ? { type: "accuracy", zone: best.z, zoneLabel: ACCURACY_LABEL[best.z], player: best.fg, league: best.lg }
    : lead === "tendency" ? { type: "share", figure: pct(share(tend!.g)), caption: `of his shots ${SHOT_SENTENCE[tend!.g][0]}`, group: tend!.g, title: TENDENCY_TITLE[tend!.g][tend!.high ? "high" : "low"], context: `${cap(compare(tend!.r, tend!.high))} players with ${MIN_COMPARE_FGA}+ shots in ${seasonLabel}.` }
    : lead === "corner" && cornerFact ? { type: "share", figure: pct(cornerFact.cs), caption: "of his three-point attempts came from the corners", group: null, title: CORNER_TITLE[cornerFact.high ? "high" : "low"], context: `${cap(compare(cornerFact.r, cornerFact.high))} players with ${MIN_THREES}+ threes in ${seasonLabel}.` }
    : { type: "share", figure: pct(share(ordered[0])), caption: `of his shots ${SHOT_SENTENCE[ordered[0]][0]}`, group: ordered[0] };

  return {
    status: canCompare ? "ok" : "limited",
    lead: leadData,
    headline,
    kicker,
    observations: obs.slice(0, 3),
    details,
    withheld,
    coverageNote,
    compareGroup: bench && canCompare ? { players: bench.players, cornerPlayers: bench.corner_players, minFga: bench.min_fga, minThrees: bench.min_threes } : null,
  };
}

export { ZONE_LABEL };
