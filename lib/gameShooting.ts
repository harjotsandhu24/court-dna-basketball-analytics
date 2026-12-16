/**
 * Game Shooting DNA (Phase C, owner-approved Dec 15, 2026): one game's shot selection against the same player's own
 * season, never against historical players (single-game historical matches failed their stability checks).
 *
 * The question is "given how many shots he took tonight, and how much we know about his usual mix, was tonight's mix
 * unusual for him?". The answer is a calibrated test on the seven court zones:
 *  - his usual mix: his located shots in the baseline games, lightly smoothed toward the league (PRIOR_SHOTS shots);
 *  - the statistic: the likelihood-ratio distance (G-squared) of tonight's zone counts from that mix;
 *  - the reference: simulated games of the same size, drawn with the uncertainty of his usual mix (a Dirichlet posterior)
 *    and the ordinary night-to-night variation of real games (GAME_KAPPA, fitted on half the 2026-27 players and checked on
 *    the other half: about 5% of nights are flagged at every shot count and baseline size);
 *  - unusual: fewer than UNUSUAL_P of simulated ordinary nights are this far from his mix.
 * Small games are not unusual by default: a 9-shot night must be far further from his mix than a 25-shot night.
 * Accuracy is not part of it. Deterministic: the simulation is seeded by the game and player.
 */
import { ZONE_KEYS, ZONE_LABEL, type Zone7 } from "./shotPatterns";

/** League mix of located shots, 2026-27 through Dec 13 (ZONE_KEYS order); used only as a light prior. */
export const LEAGUE_PRIOR = [0.232, 0.198, 0.0957, 0.0454, 0.1186, 0.3024, 0.008];
export const PRIOR_SHOTS = 5;
export const GAME_KAPPA = 40;
export const UNUSUAL_P = 0.05;
export const SIMULATIONS = 2000;
/** Below these, no verdict: the game's shots and his baseline are described, not judged. */
export const MIN_GAME_SHOTS = 8;
export const MIN_BASE_SHOTS = 50;
export const MIN_BASE_GAMES = 3;

/** Zone index from a shot in the tenths-of-a-foot frame relative to the hoop (the historical files' frame). */
export function zoneOf(x: number, y: number, three: boolean): number {
  const d2 = x * x + y * y;
  if (three) return d2 >= 90000 ? 6 : y <= 92 ? 4 : 5;
  return d2 < 900 ? 0 : d2 < 10000 ? 1 : d2 < 25600 ? 2 : 3;
}

export function zoneCountsOf(shots: readonly { x: number; y: number; three: boolean; made?: boolean }[]): { z: number[]; m: number[] } {
  const z = [0, 0, 0, 0, 0, 0, 0], m = [0, 0, 0, 0, 0, 0, 0];
  for (const s of shots) {
    const i = zoneOf(s.x, s.y, s.three);
    z[i]++;
    if (s.made) m[i]++;
  }
  return { z, m };
}

/* ---- seeded random numbers (mulberry32), gamma (Marsaglia-Tsang), Dirichlet, multinomial ---- */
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
function normal(u: () => number): number {
  let x = 0;
  while (x === 0) x = u();
  return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * u());
}
function gamma(shape: number, u: () => number): number {
  if (shape < 1) return gamma(shape + 1, u) * Math.pow(u() || 1e-12, 1 / shape);
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number, v: number;
    do { x = normal(u); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const w = u();
    if (w < 1 - 0.0331 * x * x * x * x || Math.log(w) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
function dirichlet(a: readonly number[], u: () => number): number[] {
  const g = a.map((x) => gamma(Math.max(x, 1e-6), u));
  const s = g.reduce((p, q) => p + q, 0);
  return g.map((x) => x / s);
}
function multinomial(n: number, p: readonly number[], u: () => number): number[] {
  const out = new Array(p.length).fill(0);
  for (let k = 0; k < n; k++) {
    let r = u(), i = 0;
    while (i < p.length - 1 && r >= p[i]) { r -= p[i]; i++; }
    out[i]++;
  }
  return out;
}
function gstat(o: readonly number[], e: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < o.length; i++) if (o[i] > 0) s += o[i] * Math.log(o[i] / e[i]);
  return 2 * s;
}
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface GameShootingTest {
  /** share of simulated ordinary nights at least this far from his usual mix */
  p: number;
  unusual: boolean;
  usual: number[];
}

/** The calibrated test (see the module note). `game` and `base` are zone counts in ZONE_KEYS order. */
export function testGame(game: readonly number[], base: readonly number[], seed: number, sims = SIMULATIONS): GameShootingTest {
  const a = base.map((b, i) => b + PRIOR_SHOTS * LEAGUE_PRIOR[i]);
  const sa = a.reduce((x, y) => x + y, 0);
  const usual = a.map((x) => x / sa);
  const n = game.reduce((x, y) => x + y, 0);
  const e = usual.map((p) => n * p);
  const s = gstat(game, e);
  const u = rng(seed);
  let hits = 0;
  for (let k = 0; k < sims; k++) {
    const p = dirichlet(a, u);
    const q = dirichlet(p.map((x) => GAME_KAPPA * x), u);
    if (gstat(multinomial(n, q, u), e) >= s - 1e-9) hits++;
  }
  const p = (1 + hits) / (1 + sims);
  return { p, unusual: p < UNUSUAL_P, usual };
}

export type Verdict = "unusual" | "usual" | "few_shots" | "few_games";
export const VERDICT_TEXT: Record<Verdict, string> = {
  unusual: "Unusual shot selection for him",
  usual: "Within his usual range",
  few_shots: `Too few shots to judge (under ${MIN_GAME_SHOTS} recorded)`,
  few_games: "Not enough earlier games to judge",
};

export interface ZoneLine {
  zone: Zone7;
  label: string;
  game: number;
  n: number;
  usual: number;
  /** tonight minus what his usual mix would give for this many shots */
  extra: number;
}

/** Zones where he shot noticeably more or less than usual: at least 2 shots and 10 points away from his usual share. */
export function zoneLines(game: readonly number[], usual: readonly number[]): { more: ZoneLine[]; fewer: ZoneLine[]; all: ZoneLine[] } {
  const n = game.reduce((x, y) => x + y, 0);
  const all = ZONE_KEYS.map((zone, i) => ({ zone, label: ZONE_LABEL[zone], game: game[i], n, usual: usual[i], extra: game[i] - n * usual[i] }));
  const big = (l: ZoneLine) => n > 0 && Math.abs(l.extra) >= 2 && Math.abs(l.game / n - l.usual) >= 0.1;
  return {
    all,
    more: all.filter((l) => l.extra > 0 && big(l)).sort((a, b) => b.extra - a.extra).slice(0, 2),
    fewer: all.filter((l) => l.extra < 0 && big(l)).sort((a, b) => a.extra - b.extra).slice(0, 2),
  };
}

export function verdictFor(n: number, baseShots: number, baseGames: number, t: GameShootingTest | null): Verdict {
  if (n < MIN_GAME_SHOTS) return "few_shots";
  if (baseShots < MIN_BASE_SHOTS || baseGames < MIN_BASE_GAMES || !t) return "few_games";
  return t.unusual ? "unusual" : "usual";
}
