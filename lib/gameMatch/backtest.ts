/**
 * Backtest and calibration for the Daily DNA Match model, on real completed games (the 2025-26 regular season).
 *
 * Leak-free design:
 *  - Games are split by game id into a calibration half (even hash) and an evaluation half (odd hash). Game-to-game
 *    variance (tau^2) and the alternative-match tolerance are fitted on the calibration half only; every reported
 *    metric comes from the evaluation half.
 *  - Retrieval target: the player's PREVIOUS season (2024-25). A 2025-26 game is not part of that season, so the
 *    target never contains the game being matched. (The player's own 2025-26 season is used only to fit tau^2, on the
 *    calibration half.)
 *
 * Questions answered (docs/daily-dna-match.md):
 *  1. Discrimination: where does the player's own previous season rank among ~10,000 seasons for one of his games?
 *     Compared with a points-only baseline, a plain box-score baseline (points, rebounds, assists per 36 minutes) and
 *     the same features without the noise weighting.
 *  2. Points/minutes confound: how many style features agree between a game and its closest match, per method.
 *  3. Stability: re-sample a game's counts (parametric bootstrap) and see whether the closest match holds.
 *  4. Archetype cases: high-volume three-point shooters, interior scorers, playmakers, rebounders, defensive games,
 *     efficient low-volume and high-volume inefficient scoring, unusual lines.
 *  5. Missing features: drop each feature in turn and measure the retrieval change.
 *  6. Alternatives: distribution of the gap between the closest and the 2nd/3rd closest seasons, and the tolerance.
 */
import { GAME_FEATURES, MAX_DISTANCE, candidatesFrom, distance, gameProfile as baseProfile, matchGame, gapStandardError, DEFAULT_PARAMS, type Box, type Candidate, type GameFeature, type GameInput, type GameProfile, type ModelParams, type Pool } from "./model";

export interface BacktestGame extends GameInput {
  gameId: string;
  playerId: string; // historical (Basketball-Reference) id
  date: string;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.max(0, Math.floor(q * (a.length - 1))))];
};
const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Deterministic pseudo-random numbers (mulberry32) so the bootstrap is reproducible. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function poisson(lambda: number, u: () => number): number {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= u();
  } while (p > L && k < 200);
  return k - 1;
}
function binomial(n: number, p: number, u: () => number): number {
  let k = 0;
  for (let i = 0; i < n; i++) if (u() < p) k++;
  return k;
}

/** Re-sample one game's counts around what was observed (keeps attempts consistent with makes). */
function resample(b: Box, u: () => number): Box {
  const fga = Math.max(1, poisson(b.fga, u));
  const fg3a = binomial(fga, b.fga > 0 ? b.fg3a / b.fga : 0, u);
  const fg2a = fga - fg3a;
  const fg3m = binomial(fg3a, b.fg3a > 0 ? b.fg3m / b.fg3a : 0, u);
  const fg2m = binomial(fg2a, b.fga - b.fg3a > 0 ? (b.fgm - b.fg3m) / (b.fga - b.fg3a) : 0, u);
  const fta = poisson(b.fta, u);
  const ftm = binomial(fta, b.fta > 0 ? b.ftm / b.fta : 0, u);
  const oreb = poisson(b.oreb, u);
  const dreb = poisson(b.dreb, u);
  return { ...b, fga, fg3a, fgm: fg2m + fg3m, fg3m, fta, ftm, pts: 2 * fg2m + 3 * fg3m + ftm, oreb, dreb, reb: oreb + dreb, ast: poisson(b.ast, u), tov: poisson(b.tov, u), stl: poisson(b.stl, u), blk: poisson(b.blk, u) };
}

type Method = "model" | "unweighted" | "points_only" | "box_only";

export function runBacktest(games: BacktestGame[], pool: Pool, opts: { evalSample?: number; bootstrapSample?: number; bootstrapReps?: number; eligibility?: ModelParams["eligibility"]; skipGrid?: boolean } = {}) {
  const evalSample = opts.evalSample ?? 1500;
  const cands = candidatesFrom(pool);
  const bySeason = new Map<string, Candidate>(cands.map((c) => [`${c.playerId}_${c.season}`, c]));
  const calib = games.filter((g) => hash(g.gameId) % 2 === 0);
  const evalAll = games.filter((g) => hash(g.gameId) % 2 === 1);

  // ---- 1. Noise calibration on the calibration half, against the player's own season: for each feature fit
  // residual^2 = scale * (analytic sampling variance) + tau^2 by least squares (scale clamped to [0.2, 3], tau^2 >= 0.02).
  const elig = opts.eligibility ?? DEFAULT_PARAMS.eligibility;
  const raw0: ModelParams = { tau2: Object.fromEntries(GAME_FEATURES.map((f) => [f, 0])) as Record<GameFeature, number>, scale: Object.fromEntries(GAME_FEATURES.map((f) => [f, 1])) as Record<GameFeature, number>, eligibility: elig };
  const resid: number[][] = GAME_FEATURES.map(() => []);
  const samp: number[][] = GAME_FEATURES.map(() => []);
  let calibUsed = 0;
  for (const g of calib) {
    const own = bySeason.get(`${g.playerId}_2026`);
    if (!own) continue;
    const prof = baseProfile(g, pool, raw0);
    if (!prof.eligible) continue;
    calibUsed++;
    GAME_FEATURES.forEach((_, k) => {
      resid[k].push((prof.z[k] - own.z[k]) ** 2);
      samp[k].push(prof.sampling[k]);
    });
  }
  const fit = GAME_FEATURES.map((f, k) => {
    const xs = samp[k];
    const ys = resid[k];
    const n = Math.max(1, xs.length);
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < xs.length; i++) {
      sxy += (xs[i] - mx) * (ys[i] - my);
      sxx += (xs[i] - mx) ** 2;
    }
    let scale = sxx > 0 ? sxy / sxx : 1;
    scale = Math.min(3, Math.max(0.2, scale));
    const tau = Math.max(0.02, my - scale * mx);
    return { f, scale: r3(scale), tau2: r3(tau), meanResidual2: r3(my), meanSampling: r3(mx) };
  });
  const tau2 = Object.fromEntries(fit.map((x) => [x.f, x.tau2])) as Record<GameFeature, number>;
  const scale = Object.fromEntries(fit.map((x) => [x.f, x.scale])) as Record<GameFeature, number>;
  const params: ModelParams = { tau2, scale, eligibility: elig };
  const gameProfile = (g: GameInput, p: Pool, prm: ModelParams = params) => baseProfile(g, p, prm);

  // ---- eligibility grid on the calibration half: share of player-games eligible and own-prior-season retrieval.
  const evalTargets = (list: BacktestGame[]) => list.filter((g) => bySeason.has(`${g.playerId}_2025`));

  function percentileOfTarget(prof: GameProfile, target: Candidate, method: Method, g: GameInput, drop?: number): number {
    const score = scorer(prof, method, g, drop);
    const t = score(target);
    let below = 0;
    for (const c of cands) if (score(c) < t) below++;
    return below / cands.length; // 0 = ranked first
  }

  function per36(b: Box) {
    return { pts: (36 * b.pts) / b.min, reb: (36 * b.reb) / b.min, ast: (36 * b.ast) / b.min };
  }
  // Box-only baseline needs season per-36 values; they are not in the pool, so it uses the same pool features that
  // carry those counts (points per 100, rebound rate, assist rate) without weighting: "what a box score shows".
  const BOX_IDX = [GAME_FEATURES.indexOf("pts_per_100_poss"), GAME_FEATURES.indexOf("trb_percent"), GAME_FEATURES.indexOf("ast_percent")];
  const PTS = GAME_FEATURES.indexOf("pts_per_100_poss");
  function scorer(prof: GameProfile, method: Method, _g: GameInput, drop?: number) {
    void per36;
    if (method === "points_only") return (c: Candidate) => (prof.z[PTS] - c.z[PTS]) ** 2;
    if (method === "box_only") return (c: Candidate) => BOX_IDX.reduce((a, k) => a + (prof.z[k] - c.z[k]) ** 2, 0);
    if (method === "unweighted") return (c: Candidate) => prof.z.reduce((a, z, k) => a + (z - c.z[k]) ** 2, 0);
    if (drop != null) {
      const p2 = { ...prof, variance: prof.variance.map((v, k) => (k === drop ? 1e9 : v)) };
      return (c: Candidate) => distance(p2, c);
    }
    return (c: Candidate) => distance(prof, c);
  }

  const grid: Array<{ minMinutes: number; minPlays: number; eligibleShare: number; medianPercentile: number; top5pct: number; n: number }> = [];
  const calibTargets = evalTargets(calib).filter((_, i) => i % 5 === 0).slice(0, 400);
  if (!opts.skipGrid) {
    for (const minMinutes of [10, 15, 20, 25]) {
      for (const minPlays of [5, 8, 12, 16]) {
        const e = { minMinutes, minPlays, minFga: Math.min(elig.minFga, minPlays) };
        const share = calib.filter((g) => baseProfile(g, pool, { ...params, eligibility: e }).eligible).length / Math.max(1, calib.length);
        const pcts: number[] = [];
        for (const g of calibTargets) {
          const prof = baseProfile(g, pool, { ...params, eligibility: e });
          if (!prof.eligible) continue;
          pcts.push(percentileOfTarget(prof, bySeason.get(`${g.playerId}_2025`)!, "model", g));
        }
        grid.push({ minMinutes, minPlays, eligibleShare: r3(share), medianPercentile: r3(median(pcts)), top5pct: r3(pcts.filter((x) => x <= 0.05).length / Math.max(1, pcts.length)), n: pcts.length });
      }
    }
  }

  // ---- 2-5. Evaluation half.
  const evalSet = evalTargets(evalAll).filter((_, i) => i % Math.max(1, Math.floor(evalTargets(evalAll).length / evalSample)) === 0).slice(0, evalSample);
  const methods: Method[] = ["model", "unweighted", "points_only", "box_only"];
  const pct: Record<Method, number[]> = { model: [], unweighted: [], points_only: [], box_only: [] };
  const agree: Record<Method, number[]> = { model: [], unweighted: [], points_only: [], box_only: [] };
  const ptsGap: Record<Method, number[]> = { model: [], unweighted: [], points_only: [], box_only: [] };
  const gaps2: number[] = [];
  const gaps3: number[] = [];
  const truthGap: number[] = [];
  const dropPct: number[][] = GAME_FEATURES.map(() => []);
  let evalEligible = 0;
  for (const g of evalSet) {
    const prof = gameProfile(g, pool);
    if (!prof.eligible) continue;
    evalEligible++;
    const target = bySeason.get(`${g.playerId}_2025`)!;
    for (const m of methods) {
      pct[m].push(percentileOfTarget(prof, target, m, g));
      // closest match under this method (other players only), then count agreeing features (|dz| < 0.75)
      const score = scorer(prof, m, g);
      let best: Candidate | null = null;
      let bd = Infinity;
      for (const c of cands) {
        if (c.playerId === g.playerId) continue;
        const d = score(c);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      if (best) {
        agree[m].push(prof.z.filter((z, k) => Math.abs(z - best!.z[k]) < 0.75).length);
        ptsGap[m].push(Math.abs(prof.z[PTS] - best.z[PTS]));
      }
    }
    const res = matchGame(prof, cands, { excludePlayerId: g.playerId, altZ: Infinity });
    if (res.matches.length >= 3) {
      gaps2.push(res.matches[1].distance - res.matches[0].distance);
      gaps3.push(res.matches[2].distance - res.matches[0].distance);
    }
    // How far the player's own previous season sits from the closest season, when it is a strong candidate (top 5%).
    const dTarget = distance(prof, target);
    const all = matchGame(prof, cands, { altZ: Infinity, max: 1 });
    if (pct.model[pct.model.length - 1] <= 0.05) truthGap.push(dTarget - all.matches[0].distance);
    if (evalEligible <= 400) GAME_FEATURES.forEach((_, k) => dropPct[k].push(percentileOfTarget(prof, target, "model", g, k)));
  }

  const truthGapMedian = r3(median(truthGap));
  const bestD: number[] = [];
  for (const g of evalSet) {
    const prof = gameProfile(g, pool);
    if (!prof.eligible) continue;
    const m = matchGame(prof, cands, { excludePlayerId: g.playerId, altZ: Infinity, max: 1 });
    if (m.matches[0]) bestD.push(m.matches[0].distance);
    else bestD.push(Infinity);
  }

  // ---- Stability (parametric bootstrap) and the alternative threshold. For each game, the closest three seasons are
  // fixed; the game's counts are re-sampled; we record how often the closest stays closest and how often each
  // alternative comes out ahead of it, against the alternative's gap measured in standard errors (gap / SE).
  const u = rng(20261129);
  const bootN = opts.bootstrapSample ?? 150;
  const reps = opts.bootstrapReps ?? 12;
  let sameTop = 0;
  let inTop3 = 0;
  let trials = 0;
  const altObs: Array<{ ratio: number; wins: number; n: number }> = [];
  for (const g of evalSet.slice(0, bootN)) {
    const prof = gameProfile(g, pool);
    if (!prof.eligible) continue;
    const top = matchGame(prof, cands, { excludePlayerId: g.playerId, altZ: Infinity }).matches;
    const base = top[0]?.candidate;
    if (!base) continue;
    const alts = top.slice(1).map((m) => ({ c: m.candidate, ratio: (m.distance - top[0].distance) / gapStandardError(prof, base, m.candidate), wins: 0, n: 0 }));
    for (let r = 0; r < reps; r++) {
      const p2 = gameProfile({ ...g, player: resample(g.player, u) }, pool);
      if (!p2.eligible) continue;
      const m = matchGame(p2, cands, { excludePlayerId: g.playerId, altZ: Infinity }).matches;
      trials++;
      if (m[0]?.candidate.playerId === base.playerId && m[0]?.candidate.season === base.season) sameTop++;
      if (m.some((x) => x.candidate.playerId === base.playerId && x.candidate.season === base.season)) inTop3++;
      const dBase = distance(p2, base);
      for (const a of alts) {
        a.n++;
        if (distance(p2, a.c) < dBase) a.wins++;
      }
    }
    for (const a of alts) altObs.push({ ratio: a.ratio, wins: a.wins, n: a.n });
  }
  const thresholds = [0.25, 0.5, 0.75, 1, 1.5, 2, 3].map((c) => {
    const inn = altObs.filter((a) => a.ratio <= c);
    const out = altObs.filter((a) => a.ratio > c);
    const rate = (xs: typeof altObs) => xs.reduce((s, a) => s + a.wins, 0) / Math.max(1, xs.reduce((s, a) => s + a.n, 0));
    return { altZ: c, alternativesShownShare: r3(inn.length / Math.max(1, altObs.length)), shownBeatClosestRate: r3(rate(inn)), hiddenBeatClosestRate: r3(rate(out)) };
  });

  // ---- Archetype cases on the evaluation half (any player, not only those with a previous season).
  const Z = (f: GameFeature) => GAME_FEATURES.indexOf(f);
  const cases: Array<{ name: string; test: (b: Box) => boolean; feature: GameFeature; sign: 1 | -1 }> = [
    { name: "High-volume three-point shooting", test: (b) => b.fga >= 15 && b.fg3a / b.fga >= 0.55, feature: "percent_fga_from_x3p_range", sign: 1 },
    { name: "Interior scoring", test: (b) => b.fga >= 12 && b.fg3a / b.fga <= 0.05, feature: "percent_fga_from_x3p_range", sign: -1 },
    { name: "Playmaking", test: (b) => b.ast >= 11, feature: "ast_percent", sign: 1 },
    { name: "Rebounding center", test: (b) => b.reb >= 15, feature: "trb_percent", sign: 1 },
    { name: "Defensive activity", test: (b) => b.stl + b.blk >= 6, feature: "stl_percent", sign: 1 },
    { name: "Efficient low volume", test: (b) => b.fga <= 10 && b.pts / (2 * (b.fga + 0.44 * b.fta)) >= 0.72, feature: "ts_percent", sign: 1 },
    { name: "High volume, inefficient", test: (b) => b.fga >= 22 && b.pts / (2 * (b.fga + 0.44 * b.fta)) <= 0.46, feature: "ts_percent", sign: -1 },
    { name: "Triple-double", test: (b) => [b.pts, b.reb, b.ast].filter((x) => x >= 10).length >= 3, feature: "ast_percent", sign: 1 },
  ];
  const caseOut = cases.map((cs) => {
    const hits = evalAll.filter((g) => cs.test(g.player)).slice(0, 60);
    let consistent = 0;
    let n = 0;
    const examples: Array<{ gameId: string; date: string; playerId: string; line: string; matches: string[] }> = [];
    for (const g of hits) {
      const prof = gameProfile(g, pool);
      if (!prof.eligible) continue;
      const m = matchGame(prof, cands, { excludePlayerId: g.playerId });
      const top = m.matches[0]?.candidate;
      if (!top) continue;
      n++;
      if (cs.sign * top.z[Z(cs.feature)] >= 0.75) consistent++;
      if (examples.length < 3) {
        const b = g.player;
        examples.push({ gameId: g.gameId, date: g.date, playerId: g.playerId, line: `${b.pts} PTS ${b.reb} REB ${b.ast} AST ${b.stl} STL ${b.blk} BLK, ${b.fgm}-${b.fga} FG, ${b.fg3m}-${b.fg3a} 3P, ${b.ftm}-${b.fta} FT, ${Math.round(b.min)} MIN`, matches: m.matches.map((x) => `${x.candidate.name} ${x.candidate.season - 1}-${String(x.candidate.season).slice(-2)} (d=${r3(x.distance)}, rank ${x.rank})`) });
      }
    }
    return { case: cs.name, games: n, topMatchSharesTheDefiningTrait: r3(consistent / Math.max(1, n)), examples };
  });

  const summary = (m: Method) => ({
    medianPercentile: r3(median(pct[m])),
    top1pct: r3(pct[m].filter((x) => x <= 0.01).length / Math.max(1, pct[m].length)),
    top5pct: r3(pct[m].filter((x) => x <= 0.05).length / Math.max(1, pct[m].length)),
    medianFeaturesAgreeingWithClosestMatch: median(agree[m]),
    medianPointsGapToClosestMatchZ: r3(median(ptsGap[m])),
  });

  // How many matches each evaluation game would show with the fitted tolerance.
  const shown = { one: 0, two: 0, three: 0 };
  for (const g of evalSet.slice(0, 400)) {
    const prof = gameProfile(g, pool);
    if (!prof.eligible) continue;
    const n = matchGame(prof, cands, { excludePlayerId: g.playerId }).matches.length;
    if (n === 1) shown.one++;
    else if (n === 2) shown.two++;
    else shown.three++;
  }

  return {
    data: { games: games.length, calibrationGames: calib.length, evaluationGames: evalAll.length, calibrationUsedForTau: calibUsed, evaluationWithPreviousSeason: evalSet.length, evaluationEligible: evalEligible, candidates: cands.length },
    tau2,
    noiseScale: scale,
    noiseFit: fit,
    eligibility: elig,
    eligibilityGrid: grid,
    retrievalOfOwnPreviousSeason: Object.fromEntries(methods.map((m) => [m, summary(m)])),
    missingFeature: Object.fromEntries(GAME_FEATURES.map((f, k) => [f, { medianPercentileWithoutIt: r3(median(dropPct[k])), n: dropPct[k].length }])),
    alternatives: { gap2: { p25: r3(quantile(gaps2, 0.25)), median: r3(median(gaps2)), p75: r3(quantile(gaps2, 0.75)) }, gap3: { p25: r3(quantile(gaps3, 0.25)), median: r3(median(gaps3)), p75: r3(quantile(gaps3, 0.75)) }, truthGapMedian, truthGapN: truthGap.length, matchesShown: shown, thresholds },
    closestDistance: { median: r3(median(bestD.filter(Number.isFinite))), p95: r3(quantile(bestD.filter(Number.isFinite), 0.95)), noPlausibleMatchShare: r3(bestD.filter((d) => !Number.isFinite(d)).length / Math.max(1, bestD.length)) },
    stability: { trials, closestUnchanged: r3(sameTop / Math.max(1, trials)), closestStaysInTop3: r3(inTop3 / Math.max(1, trials)) },
    archetypeCases: caseOut,
  };
}

/**
 * Style Resemblance calibration and validation (gsr-2), with the deployed model parameters (DEFAULT_PARAMS).
 *
 * Yardstick: D(game, the player's own 2025-26 season) over eligible games of the EVALUATION half (the half not used to
 * fit tau^2). That half is split again by game id: the "fit" quarter gives the 101 quantiles stored in
 * calibration.json; the "check" quarter tests them.
 *
 *  - Uniformity: if the scale means what it says, own-season resemblance in the check quarter is uniform on 0-100
 *    (each decile ~10%), overall and within minutes terciles (so short and long games are on the same scale).
 *  - Meaning in practice: resemblance of the closest, 2nd and 3rd shown matches, and of the player's own PREVIOUS
 *    season (a real, leak-free analogue), on check games.
 *  - The quality bound MAX_DISTANCE expressed on the new scale.
 * Note: the own 2025-26 season includes the game itself (about 1/70 of it), which makes own-season distances a bit
 * smaller and so the scale slightly stricter for every other season.
 */
export function calibrateResemblance(games: BacktestGame[], pool: Pool, quantilesOverride?: number[]) {
  const cands = candidatesFrom(pool);
  const bySeason = new Map<string, Candidate>(cands.map((c) => [`${c.playerId}_${c.season}`, c]));
  const evalHalf = games.filter((g) => hash(g.gameId) % 2 === 1);
  const fitQ = evalHalf.filter((g) => (hash(g.gameId) >>> 1) % 2 === 0);
  const checkQ = evalHalf.filter((g) => (hash(g.gameId) >>> 1) % 2 === 1);
  const own = (set: BacktestGame[]) => {
    const out: Array<{ g: BacktestGame; d: number; prof: GameProfile }> = [];
    for (const g of set) {
      const o = bySeason.get(`${g.playerId}_2026`);
      if (!o) continue;
      const prof = baseProfile(g, pool);
      if (!prof.eligible) continue;
      out.push({ g, d: distance(prof, o), prof });
    }
    return out;
  };
  const fit = own(fitQ);
  const sorted = fit.map((x) => x.d).sort((a, b) => a - b);
  const quantiles = quantilesOverride ?? Array.from({ length: 101 }, (_, i) => r3(sorted[Math.min(sorted.length - 1, Math.round((i / 100) * (sorted.length - 1)))]));
  const res = (d: number) => {
    const q = quantiles;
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
    return 100 * (1 - f);
  };
  const check = own(checkQ);
  const deciles = (xs: number[]) => {
    const c = Array(10).fill(0);
    for (const x of xs) c[Math.min(9, Math.floor(x / 10))]++;
    return c.map((v) => r3(v / Math.max(1, xs.length)));
  };
  const checkRes = check.map((x) => res(x.d));
  const sortedRes = [...checkRes].sort((a, b) => a - b);
  let ks = 0;
  sortedRes.forEach((v, i) => (ks = Math.max(ks, Math.abs((i + 1) / sortedRes.length - v / 100), Math.abs(i / sortedRes.length - v / 100))));
  const mins = check.map((x) => x.g.player.min).sort((a, b) => a - b);
  const t1 = mins[Math.floor(mins.length / 3)];
  const t2 = mins[Math.floor((2 * mins.length) / 3)];
  const byMin = {
    short: deciles(check.filter((x) => x.g.player.min < t1).map((x) => res(x.d))),
    middle: deciles(check.filter((x) => x.g.player.min >= t1 && x.g.player.min < t2).map((x) => res(x.d))),
    long: deciles(check.filter((x) => x.g.player.min >= t2).map((x) => res(x.d))),
    cutoffs: [r3(t1), r3(t2)],
  };
  const shownRes: number[][] = [[], [], []];
  const counts = { one: 0, two: 0, three: 0, none: 0 };
  const prevRes: number[] = [];
  for (const x of check.slice(0, 900)) {
    const m = matchGame(x.prof, cands, { excludePlayerId: x.g.playerId });
    if (m.matches.length === 0) counts.none++;
    else if (m.matches.length === 1) counts.one++;
    else if (m.matches.length === 2) counts.two++;
    else counts.three++;
    m.matches.forEach((mm, i) => shownRes[i].push(res(mm.distance)));
    const prev = bySeason.get(`${x.g.playerId}_2025`);
    if (prev) prevRes.push(res(distance(x.prof, prev)));
  }
  const dist = (xs: number[]) => ({ n: xs.length, p10: r3(quantile(xs, 0.1)), median: r3(median(xs)), p90: r3(quantile(xs, 0.9)) });
  return {
    fitGames: fit.length,
    checkGames: check.length,
    quantiles,
    validation: { checkDeciles: deciles(checkRes), ksMaxDeviation: r3(ks), meanCheckResemblance: r3(checkRes.reduce((a, b) => a + b, 0) / Math.max(1, checkRes.length)), byMinutes: byMin },
    meaning: { closest: dist(shownRes[0]), second: dist(shownRes[1]), third: dist(shownRes[2]), ownPreviousSeason: dist(prevRes), qualityBound: r3(res(MAX_DISTANCE)) },
    matchesShownWithRankedRule: counts,
  };
}
