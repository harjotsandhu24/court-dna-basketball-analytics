import { nonzeroPct } from "@/lib/format";
/**
 * Daily DNA Match: which historical player-season did ONE game most resemble?
 *
 * This is its own model, separate from the 12-feature Style Match (lib/similarity.ts), which it does not touch. It
 * compares one game against season-long profiles, so it has to account for how little one game measures:
 *
 *  1. The game's profile uses the same Basketball-Reference definitions as the historical seasons (computed with the
 *     same formulas as the current-season Style Match, lib/style/features.ts), on the ten box-score features:
 *     points per 100 possessions, usage, true shooting, free-throw rate, three-point attempt share, assist, turnover,
 *     rebound, steal and block rates. Minutes and pace are already inside those rates (they are per possession or per
 *     opportunity while the player was on the floor).
 *  2. Era (gsr-8): every historical season is standardized against its own season, and the game against ITS own season
 *     (games after the latest historical season use 2025-26), by the mean and population standard deviation of that
 *     season's qualified pool, without clipping. Values beyond 2.5 standard deviations are then compressed smoothly,
 *     z' = 2.5 + log(1 + |z| - 2.5), for the game and every season alike: an extreme level still counts as extreme, but
 *     no longer swamps every other measure. (gsr-7 clipped everything at the season's 1st/99th percentile and measured
 *     every game against 2025-26; the audit in research/game_match_audit/ shows both distorted exceptional and older
 *     games.) So "high" means high for the era.
 *  3. One game is noisy, and unevenly so: 4 free-throw attempts say little, 20 field-goal attempts say more. Each
 *     feature's game value gets a sampling variance from the game's own opportunities (attempts, possessions,
 *     available rebounds...), plus a calibrated game-to-game variance (TAU2, estimated from real 2025-26 games in the
 *     backtest; gsr-8 refit in research/game_match_audit/gsr8_calibrate.audit.ts). A feature counts in proportion to how
 *     precisely this game measured it. The sampling variance is carried through the compression (delta method).
 *  4. The score for a season is the standardized squared distance  D = sum_f (z_game - z_season)^2 / (v_f + tau_f^2):
 *     the Gaussian negative log-likelihood (up to a constant) that a player with that season's profile produces this
 *     game. Lower is closer. Points alone never decide it: scoring volume is one feature of ten.
 *
 * Pure: no fetches and no framework imports, so the server, the tests and the backtest run the same code.
 */
import calibration from "./calibration.json";

export const GAME_MATCH_MODEL_VERSION = "gsr-8";

export const GAME_FEATURES = [
  "pts_per_100_poss",
  "usg_percent",
  "ts_percent",
  "f_tr",
  "percent_fga_from_x3p_range",
  "ast_percent",
  "tov_percent",
  "trb_percent",
  "stl_percent",
  "blk_percent",
] as const;
export type GameFeature = (typeof GAME_FEATURES)[number];

export interface Box {
  min: number;
  pts: number;
  fgm: number;
  fga: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
  oreb: number;
  dreb: number;
  reb: number;
  ast: number;
  tov: number;
  stl: number;
  blk: number;
}

/** One player's game with his team's and the opponent's lines from the same game. Team `min` is team player-minutes (5 x game length). */
export interface GameInput {
  player: Box;
  team: Box;
  opp: Box;
}

export interface Pool {
  features: string[];
  seasons: Record<string, { lo: number[]; hi: number[]; mean: number[]; sd: number[]; n: number }>;
  /** [player_id, season, team, name, pos_group, archetype, ...12 raw feature values in `features` order] */
  rows: (string | number | null)[][];
}

export interface Candidate {
  playerId: string;
  season: number;
  team: string;
  name: string;
  posGroup: string;
  archetype: string;
  z: number[]; // in GAME_FEATURES order
  raw: number[]; // the season's own values, same order
}

/** Minimum game sample before any match is produced (see docs/daily-dna-match.md for the backtest behind them). */
export const ELIGIBILITY = calibration.eligibility as { minMinutes: number; minPlays: number; minFga: number };
/** Game-to-game variance beyond sampling noise, per feature, in z units (fitted on the calibration half of 2025-26 games). */
export const TAU2 = calibration.tau2 as Record<GameFeature, number>;
/** Multiplier on each feature's analytic sampling variance (fitted with TAU2: residual^2 = scale * sampling + tau^2). */
export const NOISE_SCALE = calibration.noiseScale as Record<GameFeature, number>;

export interface ModelParams {
  tau2: Record<GameFeature, number>;
  scale: Record<GameFeature, number>;
  eligibility: { minMinutes: number; minPlays: number; minFga: number };
}
export const DEFAULT_PARAMS: ModelParams = { tau2: TAU2, scale: NOISE_SCALE, eligibility: ELIGIBILITY };
/**
 * An alternative is shown only when the closest match is not clearly closer: its distance gap to the closest match is
 * at most ALT_Z standard errors of that gap (the gap's spread under one game's sampling uncertainty). Calibrated in
 * the backtest so that alternatives shown would themselves come out closest in a meaningful share of re-sampled games.
 */
export const ALT_Z = calibration.altZ as number;
/** No season farther than this is shown: the 95th percentile of the closest-season distance in the 2025-26 backtest. Beyond it a game has no convincing historical analogue. */
export const MAX_DISTANCE = calibration.maxDistance as number;
export const REFERENCE_SEASON = calibration.referenceSeason as number;
/** Standardized values beyond this many standard deviations are compressed (see the header, point 2). */
export const SOFT_LIMIT = (calibration as { soft?: number }).soft ?? 2.5;
export const soften = (z: number) => (Math.abs(z) <= SOFT_LIMIT ? z : Math.sign(z) * (SOFT_LIMIT + Math.log(1 + Math.abs(z) - SOFT_LIMIT)));
/** d soften / dz, to carry a game's sampling variance through the compression. */
const softenSlope = (z: number) => (Math.abs(z) <= SOFT_LIMIT ? 1 : 1 / (1 + Math.abs(z) - SOFT_LIMIT));
/** The season a game is standardized against: its own, within the historical seasons. */
export const scaleSeason = (season: number) => Math.max(1997, Math.min(REFERENCE_SEASON, Math.round(season)));

/**
 * Style Resemblance (0-100). Under the model, a game's distance D to a season is the noise-weighted squared gap over
 * the ten features. The yardstick is how far real games sit from their OWN player's season profile: the backtest
 * collected D(game, own season) for held-out 2025-26 games (calibration.resemblance.quantiles = its 0th..100th
 * percentiles). A match's Style Resemblance is the share of those own-season distances that are larger than this one:
 *
 *     resemblance = 100 x (1 - F_own(D))
 *
 * So 80 means: this game sits closer to that historical season's profile than 80% of real games sit to their own
 * player's season. 50 is "as close as a typical game to its own player's season". It is a fit score, not a probability
 * that the players are alike and not a chance the ranking is right. It is a monotone transform of D, so the ranking of
 * matches is exactly the same as before.
 */
const RES = (calibration as { resemblance?: { quantiles: number[] } }).resemblance;
export { matchStrength, STRENGTH_LABEL, type MatchStrength } from "./strength";

export function styleResemblance(d: number): number | null {
  const q = RES?.quantiles;
  if (!q || q.length < 2 || !Number.isFinite(d)) return null;
  const n = q.length - 1;
  let f: number;
  if (d <= q[0]) f = 0;
  else if (d >= q[n]) f = 1;
  else {
    let i = 0;
    while (i < n && q[i + 1] < d) i++;
    const span = q[i + 1] - q[i];
    f = (i + (span > 0 ? (d - q[i]) / span : 0)) / n;
  }
  return Math.max(0, Math.min(99, Math.round(100 * (1 - f))));
}

const IDX = (pool: Pool) => GAME_FEATURES.map((f) => pool.features.indexOf(f));

/**
 * Each season's scale for the ten game features: mean and population standard deviation over that season's qualified
 * pool rows with all ten values, without clipping (gsr-8). Rebuilt from the stored rows so it can never drift from them.
 */
export interface SeasonScale { mean: number[]; sd: number[] }
const scaleMemo = new WeakMap<Pool, Map<number, SeasonScale>>();
export function seasonScales(pool: Pool): Map<number, SeasonScale> {
  const hit = scaleMemo.get(pool);
  if (hit) return hit;
  const idx = IDX(pool);
  const by = new Map<number, number[][]>();
  for (const r of pool.rows) {
    const v = idx.map((j) => r[6 + j] as number | null);
    if (v.some((x) => x == null || !Number.isFinite(x))) continue;
    const s = r[1] as number;
    (by.get(s) ?? by.set(s, []).get(s)!).push(v as number[]);
  }
  const out = new Map<number, SeasonScale>();
  for (const [s, rows] of by) {
    const n = rows.length;
    const mean = GAME_FEATURES.map((_, k) => rows.reduce((a, r) => a + r[k], 0) / n);
    const sd = GAME_FEATURES.map((_, k) => Math.sqrt(rows.reduce((a, r) => a + (r[k] - mean[k]) ** 2, 0) / n));
    out.set(s, { mean, sd });
  }
  scaleMemo.set(pool, out);
  return out;
}

/** Standardized (unbounded) value of feature k against a season's scale. */
function zRaw(sc: SeasonScale, k: number, raw: number): number {
  return sc.sd[k] > 0 ? (raw - sc.mean[k]) / sc.sd[k] : 0;
}

/** Every qualified historical season as a standardized profile (era-relative). */
export function candidatesFrom(pool: Pool): Candidate[] {
  const idx = IDX(pool);
  const out: Candidate[] = [];
  for (const r of pool.rows) {
    const season = r[1] as number;
    const raw = idx.map((j) => r[6 + j] as number | null);
    if (raw.some((v) => v == null || !Number.isFinite(v))) continue;
    out.push({
      playerId: r[0] as string,
      season,
      team: r[2] as string,
      name: r[3] as string,
      posGroup: r[4] as string,
      archetype: r[5] as string,
      z: raw.map((v, k) => soften(zRaw(seasonScales(pool).get(season)!, k, v as number))),
      raw: raw as number[],
    });
  }
  return out;
}

export type Ineligible = { eligible: false; reason: "minutes" | "plays" | "attempts" | "team_context" };

export interface GameProfile {
  eligible: true;
  raw: Record<GameFeature, number>;
  /** Era-standardized values after the soft compression (what the distance uses). */
  z: number[];
  /** The same before compression, for display and checks. */
  zUnbounded: number[];
  /** The season whose scale standardized the game. */
  season: number;
  /** Total variance per feature (sampling + game-to-game), z units. */
  variance: number[];
  /** The analytic sampling variance alone (before calibration), z units; used by the backtest to fit the calibration. */
  sampling: number[];
  /** The share of each feature in the distance (1 / variance, normalized). */
  weight: number[];
}

const plays = (b: Box) => b.fga + 0.44 * b.fta + b.tov;

/** Basketball-Reference's possession estimate, averaged over both teams. */
export function possessions(t: Box, o: Box): number {
  const side = (a: Box, b: Box) => {
    const orbShare = a.oreb + b.dreb > 0 ? a.oreb / (a.oreb + b.dreb) : 0;
    return a.fga + 0.4 * a.fta - 1.07 * orbShare * (a.fga - a.fgm) + a.tov;
  };
  return 0.5 * (side(t, o) + side(o, t));
}

/**
 * The game's profile with per-feature uncertainty, or why it is not eligible. `pool` supplies the reference season's
 * transform (mean, spread, winsor bounds) used to standardize the game and to smooth tiny samples.
 */
export function gameProfile(g: GameInput, pool: Pool, params: ModelParams = DEFAULT_PARAMS, season: number = REFERENCE_SEASON): GameProfile | Ineligible {
  const { player: p, team: t, opp: o } = g;
  const { tau2, scale, eligibility } = params;
  if (!(p.min >= eligibility.minMinutes)) return { eligible: false, reason: "minutes" };
  if (!(plays(p) >= eligibility.minPlays)) return { eligible: false, reason: "plays" };
  if (!(p.fga >= eligibility.minFga)) return { eligible: false, reason: "attempts" };
  const poss = possessions(t, o);
  if (!(t.min > 0 && poss > 0 && t.fgm > 0 && t.reb + o.reb > 0 && o.fga - o.fg3a > 0)) return { eligible: false, reason: "team_context" };

  const share = p.min / (t.min / 5); // share of the team's minutes this player was on the floor
  const possOn = poss * share;
  const playsOn = plays(t) * share;
  const astOpp = Math.max(1, share * t.fgm - p.fgm);
  const rebOpp = (t.reb + o.reb) * share;
  const blkOpp = (o.fga - o.fg3a) * share;
  const tsa = p.fga + 0.44 * p.fta;

  const raw: Record<GameFeature, number> = {
    pts_per_100_poss: (100 * p.pts) / possOn,
    usg_percent: (100 * plays(p)) / playsOn,
    ts_percent: p.pts / (2 * tsa),
    f_tr: p.fta / p.fga,
    percent_fga_from_x3p_range: p.fg3a / p.fga,
    ast_percent: (100 * p.ast) / astOpp,
    tov_percent: (100 * p.tov) / plays(p),
    trb_percent: (100 * p.reb) / rebOpp,
    stl_percent: (100 * p.stl) / possOn,
    blk_percent: (100 * p.blk) / blkOpp,
  };

  // The game's own season's scale (gsr-8); priors for tiny samples use that season's averages too.
  const ref = seasonScales(pool).get(scaleSeason(season))!;
  const refMean = (f: GameFeature) => ref.mean[GAME_FEATURES.indexOf(f)];
  // Smoothed rate for the variance only (3 pseudo-opportunities at the era's average), so a 0-for-4 or 0 steals
  // doesn't claim zero uncertainty.
  const K = 3;
  const sm = (count: number, n: number, prior: number) => (count + K * prior) / (n + K);
  const binom = (count: number, n: number, prior: number) => {
    const q = Math.min(0.97, Math.max(0.03, sm(count, n, prior)));
    return (q * (1 - q)) / Math.max(n, 1);
  };
  const pois = (count: number, n: number, prior: number) => Math.max(sm(count, n, prior), 0.01) / Math.max(n, 1);

  // Sampling variance of each raw rate, on that rate's own scale.
  const v: Record<GameFeature, number> = {
    // Points come in 1s, 2s and 3s: the variance of a points count is about 2.2x its mean (Poisson with a size factor).
    pts_per_100_poss: (2.2 * (p.pts + (K * refMean("pts_per_100_poss")) / 100)) * (100 / possOn) ** 2,
    usg_percent: 1e4 * binom(plays(p), playsOn, refMean("usg_percent") / 100),
    // True shooting: points per shooting possession / 2; per-attempt points variance ~1.1 (0, 1, 2 or 3).
    ts_percent: 1.1 / 4 / Math.max(tsa, 1),
    f_tr: pois(p.fta, p.fga, refMean("f_tr")),
    percent_fga_from_x3p_range: binom(p.fg3a, p.fga, refMean("percent_fga_from_x3p_range")),
    ast_percent: 1e4 * binom(p.ast, astOpp, refMean("ast_percent") / 100),
    tov_percent: 1e4 * binom(p.tov, plays(p), refMean("tov_percent") / 100),
    trb_percent: 1e4 * binom(p.reb, rebOpp, refMean("trb_percent") / 100),
    stl_percent: 1e4 * pois(p.stl, possOn, refMean("stl_percent") / 100),
    blk_percent: 1e4 * binom(p.blk, blkOpp, refMean("blk_percent") / 100),
  };

  const z: number[] = [];
  const zUnbounded: number[] = [];
  const variance: number[] = [];
  const sampling: number[] = [];
  GAME_FEATURES.forEach((f, k) => {
    const zu = zRaw(ref, k, raw[f]);
    const s = v[f] / ref.sd[k] ** 2;
    zUnbounded.push(zu);
    z.push(soften(zu));
    sampling.push(s);
    variance.push((scale[f] ?? 1) * s * softenSlope(zu) ** 2 + (tau2[f] ?? 0));
  });
  const inv = variance.map((x) => 1 / x);
  const tot = inv.reduce((a, b) => a + b, 0);
  return { eligible: true, raw, z, zUnbounded, variance, sampling, weight: inv.map((x) => x / tot), season: scaleSeason(season) };
}

export function distance(g: GameProfile, c: Candidate): number {
  let d = 0;
  for (let k = 0; k < GAME_FEATURES.length; k++) d += (g.z[k] - c.z[k]) ** 2 / g.variance[k];
  return d;
}

export interface RankedMatch {
  candidate: Candidate;
  distance: number;
  /** 1 = closest of all eligible seasons. */
  rank: number;
}

export interface MatchResult {
  version: string;
  /** Qualified historical seasons the game was compared with (after excluding the player's own seasons). */
  pool: number;
  matches: RankedMatch[]; // closest first: 1 primary + 0-2 alternatives that pass the threshold; empty when even the closest season is implausibly far
  /** Where the closest alternative that did NOT qualify sits, for transparency (null when all three qualified). */
  nextExcluded: { distance: number; rank: number } | null;
  /**
   * The closest season of all (rank 1 in the same ordering), whether or not it passes MAX_DISTANCE. Display only: when
   * `matches` is empty the pages show it as "closest historical season, not a close match". Null with no candidates.
   */
  nearest: RankedMatch | null;
}

/**
 * The closest historical seasons for a game. One season per historical player (his closest), the game's own player
 * excluded. Up to three, closest first; every one must be inside MAX_DISTANCE (the quality bound) and the top 5% of
 * seasons. The number shown is whatever qualifies (1, 2 or 3), never padded.
 */
/** Standard error of D(b) - D(a) for this game: 2 * sqrt(sum (a_k - b_k)^2 / variance_k). */
export function gapStandardError(g: GameProfile, a: Candidate, b: Candidate): number {
  let s = 0;
  for (let k = 0; k < GAME_FEATURES.length; k++) s += (a.z[k] - b.z[k]) ** 2 / g.variance[k];
  return 2 * Math.sqrt(s);
}

/**
 * Alternatives modes. "ranked" (gsr-2..6): next closest players inside the quality bound and the top 5%.
 * "discovery" (gsr-7, the site's default): the next closest *distinct* players by the same distance, whatever their
 * closeness, each shown with its own calibrated percentile and an honest strength label -- eligibility (a qualified
 * season, one per historical player, never the game's own player) is kept, near-ties are not required. The primary
 * match still has to pass the quality bound, or no match is shown at all.
 */
export type AlternativesMode = "ranked" | "discovery";

export function matchGame(g: GameProfile, candidates: Candidate[], opts: { excludePlayerId?: string | null; max?: number; altZ?: number; nearTie?: boolean; alternatives?: AlternativesMode } = {}): MatchResult {
  const max = opts.max ?? 3;
  const altZ = opts.altZ ?? ALT_Z;
  const scored = candidates
    .filter((c) => c.playerId !== opts.excludePlayerId)
    .map((c) => ({ c, d: distance(g, c) }))
    // Deterministic order: distance, then player id, then season.
    .sort((a, b) => a.d - b.d || (a.c.playerId < b.c.playerId ? -1 : a.c.playerId > b.c.playerId ? 1 : a.c.season - b.c.season));
  const seen = new Set<string>();
  const best: RankedMatch[] = [];
  let nextExcluded: MatchResult["nextExcluded"] = null;
  const top5 = Math.max(1, Math.ceil(scored.length * 0.05));
  for (let i = 0; i < scored.length && best.length < max; i++) {
    const { c, d } = scored[i];
    if (seen.has(c.playerId)) continue;
    seen.add(c.playerId);
    const rank = i + 1;
    if (d > MAX_DISTANCE && (best.length === 0 || opts.alternatives !== "discovery")) {
      if (best.length > 0) nextExcluded = { distance: d, rank };
      break;
    }
    if (best.length === 0) {
      best.push({ candidate: c, distance: d, rank });
      continue;
    }
    // Ranked alternatives (gsr-2): the next closest players' seasons, each only inside the same quality bound
    // (MAX_DISTANCE) and the top 5% of all seasons. The older near-tie rule (ALT_Z standard errors) is kept as an option
    // for the backtest's comparison.
    const ok = opts.nearTie ? d - best[0].distance <= altZ * gapStandardError(g, best[0].candidate, c) : true;
    if (opts.alternatives === "discovery" && !opts.nearTie) {
      best.push({ candidate: c, distance: d, rank });
      continue;
    }
    if (ok && rank <= top5) best.push({ candidate: c, distance: d, rank });
    else {
      nextExcluded = { distance: d, rank };
      break;
    }
  }
  const nearest = scored.length ? { candidate: scored[0].c, distance: scored[0].d, rank: 1 } : null;
  return { version: GAME_MATCH_MODEL_VERSION, pool: scored.length, matches: best, nextExcluded, nearest };
}

/* ---------------------------------------------------------------------------------------------------------------- *
 * Plain-English reasons, generated only from features where the game and the season agree AND both stand out.       *
 * ---------------------------------------------------------------------------------------------------------------- */

const PHRASE: Record<GameFeature, { high: string; low?: string; both: string }> = {
  pts_per_100_poss: { high: "high-volume scoring", both: "scoring volume" },
  usg_percent: { high: "a big share of team plays", both: "share of team plays" },
  ts_percent: { high: "efficient shooting", low: "inefficient shooting", both: "shooting efficiency" },
  f_tr: { high: "getting to the free-throw line", low: "few free throws", both: "free-throw rate" },
  percent_fga_from_x3p_range: { high: "three-point shooting", low: "few threes", both: "three-point share" },
  ast_percent: { high: "playmaking", both: "playmaking" },
  tov_percent: { high: "a high turnover rate", low: "few turnovers", both: "turnover rate" },
  trb_percent: { high: "rebounding", low: "light rebounding", both: "rebounding" },
  stl_percent: { high: "steals", both: "steals" },
  blk_percent: { high: "shot blocking", both: "shot blocking" },
};

/**
 * One or two short reasons. A feature qualifies when the game and the season are on the same side of average by at
 * least 0.75 standard deviations each, and the difference between them is small for what one game can measure
 * (within one total standard deviation). The most precisely measured qualifying features are named first.
 */
export function reasons(g: GameProfile, c: Candidate): string[] {
  const ok = GAME_FEATURES.map((f, k) => ({ f, k }))
    .filter(({ k }) => Math.sign(g.z[k]) === Math.sign(c.z[k]) && Math.abs(g.z[k]) >= 0.75 && Math.abs(c.z[k]) >= 0.75 && Math.abs(g.z[k] - c.z[k]) <= Math.sqrt(g.variance[k]))
    .filter(({ f, k }) => g.z[k] > 0 || PHRASE[f].low)
    .sort((a, b) => g.weight[b.k] - g.weight[a.k]);
  const out: string[] = [];
  const high = ok.filter(({ k }) => g.z[k] > 0);
  const low = ok.filter(({ k }) => g.z[k] < 0);
  if (high.length >= 2) out.push(`Both stood out for ${PHRASE[high[0].f].high} and ${PHRASE[high[1].f].high}.`);
  else if (high.length === 1) out.push(`Both stood out for ${PHRASE[high[0].f].high}.`);
  if (low.length >= 1 && out.length < 2) out.push(`Both had ${PHRASE[low[0].f].low}.`);
  if (out.length === 0) {
    // No shared standout: name the two most precisely measured features where they are closest.
    const close = GAME_FEATURES.map((f, k) => ({ f, k, gap: Math.abs(g.z[k] - c.z[k]) / Math.sqrt(g.variance[k]) }))
      .sort((a, b) => a.gap - b.gap || g.weight[b.k] - g.weight[a.k])
      .slice(0, 2);
    out.push(`Similar ${PHRASE[close[0].f].both} and ${PHRASE[close[1].f].both}.`);
  }
  return out.slice(0, 2);
}

/** Per-feature comparison for the detail view: raw game value, the season's z, the game's z and its precision. */
export function featureRows(g: GameProfile, c: Candidate) {
  return GAME_FEATURES.map((f, k) => ({ feature: f, gameRaw: g.raw[f], seasonRaw: c.raw[k], gameZ: g.z[k], seasonZ: c.z[k], sd: Math.sqrt(g.variance[k]), weight: g.weight[k] }));
}

/* ---------------------------------------------------------------------------------------------------------------- *
 * Similarities and differences in plain words, from the same ten rates and the same noise model.                   *
 * ---------------------------------------------------------------------------------------------------------------- */

const UNIT: Record<GameFeature, (v: number) => string> = {
  pts_per_100_poss: (v) => `${v.toFixed(1)} pts per 100 possessions`,
  usg_percent: (v) => `${v.toFixed(0)}% of team plays`,
  ts_percent: (v) => `${(v * 100).toFixed(0)}% true shooting`,
  f_tr: (v) => `${(v * 100).toFixed(0)} free throws per 100 shots`,
  percent_fga_from_x3p_range: (v) => `${nonzeroPct(v)} of shots from three`,
  ast_percent: (v) => `assists on ${v.toFixed(0)}% of teammates' baskets`,
  tov_percent: (v) => `${v.toFixed(0)} turnovers per 100 plays`,
  trb_percent: (v) => `${v.toFixed(0)}% of available rebounds`,
  stl_percent: (v) => `${v.toFixed(1)} steals per 100 possessions`,
  blk_percent: (v) => `blocks on ${v.toFixed(1)}% of opponents' twos`,
};

/** "Similar …" wording per feature, and the "X did more of it" wording for a difference. */
const SAME: Record<GameFeature, string> = {
  pts_per_100_poss: "Similar scoring per possession",
  usg_percent: "Similar share of team plays",
  ts_percent: "Similar shooting efficiency",
  f_tr: "Similar trips to the free-throw line",
  percent_fga_from_x3p_range: "Similar three-point volume",
  ast_percent: "Similar playmaking",
  tov_percent: "Similar turnover rate",
  trb_percent: "Similar rebounding",
  stl_percent: "Similar steals rate",
  blk_percent: "Similar shot blocking",
};
const MORE: Record<GameFeature, string> = {
  pts_per_100_poss: "scored more per possession",
  usg_percent: "used a bigger share of team plays",
  ts_percent: "shot more efficiently",
  f_tr: "got to the free-throw line more",
  percent_fga_from_x3p_range: "took more of his shots from three",
  ast_percent: "set up more teammates' baskets",
  tov_percent: "turned the ball over more often",
  trb_percent: "grabbed more of the available rebounds",
  stl_percent: "got more steals",
  blk_percent: "blocked more shots",
};

export interface MatchPoint {
  feature: GameFeature;
  text: string;
  /** The game's and the season's own values, in plain units ("31 pts per 100 possessions"). */
  game: string;
  season: string;
}

/**
 * Two or three similarities and one or two differences for a game and a season.
 *
 *  - Gaps are measured era-relative (z), in units of what one game can measure (the feature's total standard
 *    deviation for this game): gap = |z_game - z_season| / sd.
 *  - Similarities: the features with the smallest gaps (at most 0.75), the more precisely measured first; features
 *    where the two also stand out from average together are preferred, since they say more about style.
 *  - Differences: the largest gaps of at least 1.5 (clearly beyond one game's noise), naming who did more of it. When
 *    nothing reaches 1.5, no difference is claimed.
 *  - The plain values shown are each side's own rates (per possession, per shot, per 100 plays...), so minutes and pace
 *    are already accounted for. A difference is only stated when the era-relative and the raw comparison agree in
 *    direction.
 */
/** Plain-number guards for explanations (z is winsorized, so a 113% vs 65% true shooting game can look close in z). */
export const EXPLAIN_SIMILAR_REL = 0.15;
export const EXPLAIN_DIFFERENT_REL = 0.25;
/** The smallest plain gap worth naming as a difference, per feature (in each feature's own units). */
export const EXPLAIN_MEANINGFUL: Record<GameFeature, number> = {
  pts_per_100_poss: 5,
  usg_percent: 4,
  ts_percent: 0.05,
  f_tr: 0.1,
  percent_fga_from_x3p_range: 0.1,
  ast_percent: 5,
  tov_percent: 4,
  trb_percent: 3,
  stl_percent: 1,
  blk_percent: 1,
};

/** How much a shared value says about playing style (shot diet and role first; steals and blocks are noisy in one game). */
const SIMILAR_RELEVANCE: Record<GameFeature, number> = {
  percent_fga_from_x3p_range: 1,
  usg_percent: 0.9,
  ast_percent: 0.9,
  f_tr: 0.8,
  trb_percent: 0.8,
  pts_per_100_poss: 0.8,
  ts_percent: 0.7,
  tov_percent: 0.6,
  blk_percent: 0.5,
  stl_percent: 0.4,
};
/** Aspects of the game, so the shown similarities don't repeat one idea (scoring volume and efficiency, say). */
const ASPECT: Record<GameFeature, string> = {
  pts_per_100_poss: "scoring",
  ts_percent: "scoring",
  usg_percent: "role",
  f_tr: "shot diet",
  percent_fga_from_x3p_range: "shot diet",
  ast_percent: "playmaking",
  tov_percent: "ball security",
  trb_percent: "rebounding",
  stl_percent: "defense",
  blk_percent: "defense",
};

/**
 * Plain gap (relative) under which a not-quite-similar measure can still be named as one of the "closest areas" when
 * nothing is similar outright. Looser than EXPLAIN_SIMILAR_REL on purpose, and always shown with both numbers.
 */
export const EXPLAIN_CLOSEST_REL = 0.25;

export function explain(g: GameProfile, c: Candidate, names: { game: string; season: string }): { similarities: MatchPoint[]; differences: MatchPoint[]; closest: MatchPoint[] } {
  const rows = GAME_FEATURES.map((f, k) => {
    const sd = Math.sqrt(g.variance[k]);
    const a = g.raw[f], b = c.raw[k];
    const rel = Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9);
    return { f, k, rel, dz: Math.abs(g.z[k] - c.z[k]), gap: Math.abs(g.z[k] - c.z[k]) / sd, signed: (g.z[k] - c.z[k]) / sd, standout: Math.sign(g.z[k]) === Math.sign(c.z[k]) && Math.min(Math.abs(g.z[k]), Math.abs(c.z[k])) >= 0.5 };
  });
  const point = (f: GameFeature, k: number, text: string): MatchPoint => ({ feature: f, text, game: UNIT[f](g.raw[f]), season: UNIT[f](c.raw[k]) });
  // Most informative first (style relevance, a shared standout trait, how well one game measures it, closeness),
  // one per aspect of the game before any repeats, so the top two never say the same thing twice.
  const close = rows
    .filter((r) => r.gap <= 0.75 && r.dz <= 0.75 && r.rel <= EXPLAIN_SIMILAR_REL) // close given one game's noise, in era terms, and in plain numbers
    .map((r) => ({ ...r, info: SIMILAR_RELEVANCE[r.f] + (r.standout ? 0.5 : 0) + 2 * g.weight[r.k] + 0.5 * (1 - r.gap / 0.75) }))
    .sort((a, b) => b.info - a.info);
  const seen = new Set<string>();
  const first = close.filter((r) => !seen.has(ASPECT[r.f]) && seen.add(ASPECT[r.f]));
  const similarities = [...first, ...close.filter((r) => !first.includes(r))]
    .slice(0, 3)
    .map((r) => point(r.f, r.k, SAME[r.f]));
  const differences = rows
    .map((r) => ({ ...r, plain: Math.abs(g.raw[r.f] - c.raw[r.k]) / EXPLAIN_MEANINGFUL[r.f], up: g.raw[r.f] > c.raw[r.k] }))
    .filter(
      (r) =>
        g.raw[r.f] !== c.raw[r.k] &&
        // clearly apart on the era scale given this game's noise, pointing the same way as the plain numbers…
        ((r.gap >= 1 && r.dz >= 1 && Math.sign(g.raw[r.f] - c.raw[r.k]) === Math.sign(r.signed)) ||
          // …or plainly apart: at least 25% and a basketball-meaningful amount (z is winsorized, so a 86% vs 61%
          // true-shooting game can look close on that scale; the visitor sees the plain numbers)
          (r.rel >= EXPLAIN_DIFFERENT_REL && r.plain >= 1)),
    )
    .sort((a, b) => b.plain - a.plain)
    .slice(0, 2)
    .map((r) => point(r.f, r.k, r.up ? `${names.game} ${MORE[r.f]} in this game than ${names.season} did that season` : `${names.season} ${MORE[r.f]} that season than ${names.game} did in this game`));
  // When nothing is similar outright: the measures that came nearest in plain numbers (within 25%), one per aspect,
  // never one already named as a difference. Shown with both values, worded as "closest", never "similar".
  const named = new Set([...similarities, ...differences].map((p) => p.feature));
  const seenNear = new Set<string>();
  const closest = similarities.length
    ? []
    : rows
        .filter((r) => !named.has(r.f) && r.rel <= EXPLAIN_CLOSEST_REL)
        .sort((a, b) => a.rel - b.rel)
        .filter((r) => !seenNear.has(ASPECT[r.f]) && seenNear.add(ASPECT[r.f]))
        .slice(0, 2)
        .map((r) => point(r.f, r.k, SAME[r.f].replace(/^Similar /, "")));
  return { similarities, differences, closest };
}

/** "Darius Acuff Jr." -> "Acuff"; "Glen Rice" -> "Rice". The shared display helper (lib/names.ts). */
export { surname } from "../names";

/* ---------------------------------------------------------------------------------------------------------------- *
 * "Why this match?" (gsr-8): generated only from the model's own inputs for the selected match.                      *
 *   - Shared tendencies: both 1+ SD on the same side of their era's average, carrying under 12% of the distance.     *
 *   - Close numbers: within one game's noise on the era scale and within 15% in plain numbers.                        *
 *   - Meaningful differences: 12%+ of the distance (10%+ when not a shared tendency), largest first.                  *
 * One measure, one list. The summary line is built from the selected rows only.                                      *
 * ---------------------------------------------------------------------------------------------------------------- */

export const WHY_LABEL: Record<GameFeature, { label: string; sub: string }> = {
  pts_per_100_poss: { label: "Scoring rate", sub: "Points per 100 possessions" },
  usg_percent: { label: "Usage rate", sub: "Share of team plays used" },
  ts_percent: { label: "True shooting", sub: "Points per shooting attempt" },
  f_tr: { label: "Free-throw rate", sub: "Free throws per shot" },
  percent_fga_from_x3p_range: { label: "Three-point share", sub: "Share of shots from three" },
  ast_percent: { label: "Assist rate", sub: "Teammates' baskets assisted" },
  tov_percent: { label: "Turnover rate", sub: "Turnovers per 100 plays" },
  trb_percent: { label: "Rebound rate", sub: "Available rebounds grabbed" },
  stl_percent: { label: "Steal rate", sub: "Steals per 100 possessions" },
  blk_percent: { label: "Block rate", sub: "Opponents' twos blocked" },
};
export function whyValue(f: GameFeature, v: number): string {
  if (f === "pts_per_100_poss") return v.toFixed(1);
  if (f === "f_tr") return v.toFixed(2);
  if (f === "ts_percent" || f === "percent_fga_from_x3p_range") return `${(100 * v).toFixed(1)}%`;
  return `${v.toFixed(1)}%`;
}
const TEND_HIGH: Record<GameFeature, string> = {
  pts_per_100_poss: "scored at a high rate",
  usg_percent: "used a big share of plays",
  ts_percent: "shot efficiently",
  f_tr: "got to the line often",
  percent_fga_from_x3p_range: "shot many threes",
  ast_percent: "assisted a high share of teammates' baskets",
  tov_percent: "turned it over often",
  trb_percent: "grabbed many available boards",
  stl_percent: "got many steals",
  blk_percent: "blocked many shots",
};
const TEND_LOW: Record<GameFeature, string> = {
  pts_per_100_poss: "scored at a low rate",
  usg_percent: "used few plays",
  ts_percent: "shot inefficiently",
  f_tr: "rarely got to the line",
  percent_fga_from_x3p_range: "took few threes",
  ast_percent: "set up few baskets",
  tov_percent: "protected the ball",
  trb_percent: "rebounded lightly",
  stl_percent: "got few steals",
  blk_percent: "blocked few shots",
};

export const WHY_TENDENCY_Z = 1;
export const WHY_TENDENCY_MAX_SHARE = 0.12;
export const WHY_DIFFERENCE_SHARE = 0.12;
export const WHY_DIFFERENCE_SHARE_PLAIN = 0.1;

export interface WhyRow {
  feature: GameFeature;
  label: string;
  sub: string;
  game: string;
  season: string;
  /** Plain-language note: the shared tendency, or who was higher and the share of the distance. */
  note: string;
  /** This measure's share of the distance (0-1). */
  share: number;
  /** Which side was higher (differences): the game or the season. */
  higher?: "game" | "season";
}
export interface WhyMatch {
  /** Shared tendencies, then the two largest differences (the card's line). */
  summary: string;
  /** The first half of the summary: what they have in common. */
  alike: string;
  /** The second half, or null when no difference carries 10%+ of the distance. */
  differ: string | null;
  tendencies: WhyRow[];
  close: WhyRow[];
  differences: WhyRow[];
  /** All ten measures in model order, shares summing to 1. */
  all: (WhyRow & { beyond: boolean })[];
  /** Measures where the game is beyond every qualified season since 1996-97 (higher than the highest or lower than the lowest). */
  beyond: GameFeature[];
  /** The subset of `beyond` where the game is above the highest season average (the rest are below the lowest). */
  beyondHigh: GameFeature[];
}

/** Each measure's part of the distance (the terms of D). */
export function contributions(g: GameProfile, c: Candidate): number[] {
  return GAME_FEATURES.map((_, k) => (g.z[k] - c.z[k]) ** 2 / g.variance[k]);
}

/** Highest and lowest season value of each measure across the candidate pool (for "beyond any season"). */
export function poolExtremes(candidates: Candidate[]): { max: number[]; min: number[] } {
  const max = GAME_FEATURES.map(() => -Infinity), min = GAME_FEATURES.map(() => Infinity);
  for (const c of candidates) for (let k = 0; k < GAME_FEATURES.length; k++) { if (c.raw[k] > max[k]) max[k] = c.raw[k]; if (c.raw[k] < min[k]) min[k] = c.raw[k]; }
  return { max, min };
}

const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const lc = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function whyThisMatch(g: GameProfile, c: Candidate, extremes: { max: number[]; min: number[] }, names: { game: string; season: string }): WhyMatch {
  const ctb = contributions(g, c);
  const D = ctb.reduce((a, b) => a + b, 0) || 1;
  const rows = GAME_FEATURES.map((f, k) => {
    const a = g.raw[f], b = c.raw[k];
    const rel = Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-9);
    const base: WhyRow = { feature: f, label: WHY_LABEL[f].label, sub: WHY_LABEL[f].sub, game: whyValue(f, a), season: whyValue(f, b), note: "", share: ctb[k] / D };
    return { ...base, k, rel, gap: Math.abs(g.z[k] - c.z[k]) / Math.sqrt(g.variance[k]), zg: g.z[k], zs: c.z[k] };
  });
  type R = (typeof rows)[number];
  const strip = (r: R): WhyRow => ({ feature: r.feature, label: r.label, sub: r.sub, game: r.game, season: r.season, note: r.note, share: r.share, ...(r.higher ? { higher: r.higher } : {}) });
  const isTend = (r: R) => Math.sign(r.zg) === Math.sign(r.zs) && Math.abs(r.zg) >= WHY_TENDENCY_Z && Math.abs(r.zs) >= WHY_TENDENCY_Z;
  const close = rows.filter((r) => r.gap <= 0.75 && r.rel <= EXPLAIN_SIMILAR_REL).sort((a, b) => a.share - b.share);
  const tend = rows
    .filter((r) => !close.includes(r) && isTend(r) && r.share < WHY_TENDENCY_MAX_SHARE)
    .sort((a, b) => Math.min(Math.abs(b.zg), Math.abs(b.zs)) - Math.min(Math.abs(a.zg), Math.abs(a.zs)))
    .map((r) => ({ ...r, note: `Both ${(r.zg > 0 ? TEND_HIGH : TEND_LOW)[r.feature]}` }));
  const tendSet = new Set(tend.map((r) => r.feature));
  const diffs = rows
    .filter((r) => !close.includes(r) && !tendSet.has(r.feature) && (r.share >= WHY_DIFFERENCE_SHARE || (!isTend(r) && r.share >= WHY_DIFFERENCE_SHARE_PLAIN)))
    .sort((a, b) => b.share - a.share)
    .map((r) => {
      const up = r.zg > r.zs;
      return { ...r, higher: (up ? "game" : "season") as "game" | "season", note: `${up ? names.game : names.season} higher ${up ? "in this game" : "that season"} · ${Math.round(100 * r.share)}% of the distance` };
    });
  const beyond = GAME_FEATURES.filter((f, k) => g.raw[f] > extremes.max[k] || g.raw[f] < extremes.min[k]);
  const alike = tend.length
    ? `Both ${joinAnd(tend.slice(0, 3).map((r) => (r.zg > 0 ? TEND_HIGH : TEND_LOW)[r.feature]))}, for their era.`
    : close.length
      ? `The closest measures were ${joinAnd(close.slice(0, 2).map((r) => lc(r.label)))}.`
      : "No single measure lines up closely; this is the nearest season overall.";
  const differ = diffs.length ? `The biggest ${diffs.length > 1 ? "gaps were" : "gap was"} ${joinAnd(diffs.slice(0, 2).map((r) => lc(r.label)))}.` : null;
  return {
    summary: [alike, differ].filter(Boolean).join(" "),
    alike,
    differ,
    tendencies: tend.map(strip),
    close: close.map(strip),
    differences: diffs.map(strip),
    all: rows.map((r) => ({ ...strip(r), beyond: beyond.includes(r.feature) })),
    beyond,
    beyondHigh: GAME_FEATURES.filter((f, k) => g.raw[f] > extremes.max[k]),
  };
}
