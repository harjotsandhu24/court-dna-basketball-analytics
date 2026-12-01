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
 *  2. Era: each historical season is standardized against its own season (winsorized at the 1st/99th percentile, the
 *     historical pipeline's exact transform, rebuilt in scripts/game_match/build_pool.py), and the game against the
 *     most recent historical season's transform (2025-26). So "high" means high for the era.
 *  3. One game is noisy, and unevenly so: 4 free-throw attempts say little, 20 field-goal attempts say more. Each
 *     feature's game value gets a sampling variance from the game's own opportunities (attempts, possessions,
 *     available rebounds...), plus a calibrated game-to-game variance (TAU2, estimated from real 2025-26 games in the
 *     backtest). A feature counts in proportion to how precisely this game measured it.
 *  4. The score for a season is the standardized squared distance  D = sum_f (z_game - z_season)^2 / (v_f + tau_f^2):
 *     the Gaussian negative log-likelihood (up to a constant) that a player with that season's profile produces this
 *     game. Lower is closer. Points alone never decide it: scoring volume is one feature of ten.
 *
 * Pure: no fetches and no framework imports, so the server, the tests and the backtest run the same code.
 */
import calibration from "./calibration.json";

export const GAME_MATCH_MODEL_VERSION = "gsr-1";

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

const IDX = (pool: Pool) => GAME_FEATURES.map((f) => pool.features.indexOf(f));

function zOf(pool: Pool, season: number, j: number, raw: number): number {
  const s = pool.seasons[String(season)];
  const v = Math.min(Math.max(raw, s.lo[j]), s.hi[j]);
  return s.sd[j] > 0 ? (v - s.mean[j]) / s.sd[j] : 0;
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
      z: raw.map((v, k) => zOf(pool, season, idx[k], v as number)),
      raw: raw as number[],
    });
  }
  return out;
}

export type Ineligible = { eligible: false; reason: "minutes" | "plays" | "attempts" | "team_context" };

export interface GameProfile {
  eligible: true;
  raw: Record<GameFeature, number>;
  z: number[];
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
export function gameProfile(g: GameInput, pool: Pool, params: ModelParams = DEFAULT_PARAMS): GameProfile | Ineligible {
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

  const ref = pool.seasons[String(REFERENCE_SEASON)];
  const idx = IDX(pool);
  const refMean = (f: GameFeature) => ref.mean[idx[GAME_FEATURES.indexOf(f)]];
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
  const variance: number[] = [];
  const sampling: number[] = [];
  GAME_FEATURES.forEach((f, k) => {
    const j = idx[k];
    z.push(zOf(pool, REFERENCE_SEASON, j, raw[f]));
    sampling.push(v[f] / ref.sd[j] ** 2);
    variance.push((scale[f] ?? 1) * (v[f] / ref.sd[j] ** 2) + (tau2[f] ?? 0));
  });
  const inv = variance.map((x) => 1 / x);
  const tot = inv.reduce((a, b) => a + b, 0);
  return { eligible: true, raw, z, variance, sampling, weight: inv.map((x) => x / tot) };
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
}

/**
 * The closest historical seasons for a game. One season per historical player (his closest), the game's own player
 * excluded. Alternatives appear only when within ALT_Z standard errors of the closest match, inside MAX_DISTANCE and inside the top 5% of seasons; the
 * number shown is whatever qualifies (1, 2 or 3), never padded.
 */
/** Standard error of D(b) - D(a) for this game: 2 * sqrt(sum (a_k - b_k)^2 / variance_k). */
export function gapStandardError(g: GameProfile, a: Candidate, b: Candidate): number {
  let s = 0;
  for (let k = 0; k < GAME_FEATURES.length; k++) s += (a.z[k] - b.z[k]) ** 2 / g.variance[k];
  return 2 * Math.sqrt(s);
}

export function matchGame(g: GameProfile, candidates: Candidate[], opts: { excludePlayerId?: string | null; max?: number; altZ?: number } = {}): MatchResult {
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
    if (d > MAX_DISTANCE) {
      if (best.length > 0) nextExcluded = { distance: d, rank };
      break;
    }
    if (best.length === 0) {
      best.push({ candidate: c, distance: d, rank });
      continue;
    }
    const se = gapStandardError(g, best[0].candidate, c);
    if (d - best[0].distance <= altZ * se && rank <= top5) best.push({ candidate: c, distance: d, rank });
    else {
      nextExcluded = { distance: d, rank };
      break;
    }
  }
  return { version: GAME_MATCH_MODEL_VERSION, pool: scored.length, matches: best, nextExcluded };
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
