/**
 * Game DNA audit engine: the production model (lib/gameMatch/model.ts, gsr-7) re-implemented with switchable
 * standardization so variants can be compared on identical inputs. With the default variant it must reproduce
 * production exactly (checked in audit.audit.ts against gameProfile/distance/matchGame).
 */
import poolJson from "@/lib/gameMatch/pool.json";
import { GAME_FEATURES, REFERENCE_SEASON, possessions, type GameFeature, type GameInput, type Pool } from "@/lib/gameMatch/model";
// Pinned to the gsr-7 calibration the audit was run against (production moved to gsr-8 on Dec 30, 2026).
import gsr7 from "./gsr7-calibration.json";
const DEFAULT_PARAMS = { tau2: gsr7.tau2 as Record<string, number>, scale: gsr7.noiseScale as Record<string, number>, eligibility: gsr7.eligibility };

export const pool = poolJson as unknown as Pool;
const IDX = GAME_FEATURES.map((f) => pool.features.indexOf(f));
export const NF = GAME_FEATURES.length;

/** How values are put on a common scale. */
export interface Variant {
  key: string;
  label: string;
  /** Which season's distribution standardizes the GAME: production uses the latest (2025-26) for every game. */
  gameRef: "latest" | "era";
  /** Clipping applied to the GAME's raw value before standardizing. */
  gameClip: "p99" | "p995" | "p999" | "none";
  /** How historical seasons (and the scale) are built: production winsorizes at 1/99 and uses mean/SD of clipped values. */
  seasonScale: "winsor99" | "raw" | "winsor995";
  /** Optional soft compression of |z| beyond c (applied to game and seasons alike): z' = c + log(1 + |z| - c). */
  soft?: number;
  /** Hard z cap (applied after standardizing, game and seasons alike). */
  zcap?: number;
}

export const PRODUCTION: Variant = { key: "prod", label: "Production (gsr-7)", gameRef: "latest", gameClip: "p99", seasonScale: "winsor99" };

interface Scale { lo: number[]; hi: number[]; mean: number[]; sd: number[]; raw: number[][] }
const q = (a: number[], p: number) => { // numpy 'linear'
  const s = [...a].sort((x, y) => x - y);
  const h = (s.length - 1) * p, i = Math.floor(h);
  return i + 1 < s.length ? s[i] + (h - i) * (s[i + 1] - s[i]) : s[i];
};
const bySeason = new Map<number, number[][]>();
for (const r of pool.rows) {
  const s = r[1] as number;
  const v = IDX.map((j) => r[6 + j] as number | null);
  if (v.some((x) => x == null || !Number.isFinite(x))) continue;
  (bySeason.get(s) ?? bySeason.set(s, []).get(s)!).push(v as number[]);
}
// Production stores lo/hi/mean/sd over ALL pool rows with that feature present (per feature); use the stored numbers
// for winsor99 so the default variant is byte-identical to production.
const scaleMemo = new Map<string, Scale>();
export function scaleOf(season: number, kind: Variant["seasonScale"]): Scale {
  const key = season + kind;
  const hit = scaleMemo.get(key);
  if (hit) return hit;
  const st = pool.seasons[String(season)];
  const rows = bySeason.get(season)!;
  const cols = GAME_FEATURES.map((_, k) => rows.map((r) => r[k]));
  let sc: Scale;
  if (kind === "winsor99") sc = { lo: IDX.map((j) => st.lo[j]), hi: IDX.map((j) => st.hi[j]), mean: IDX.map((j) => st.mean[j]), sd: IDX.map((j) => st.sd[j]), raw: cols };
  else {
    const [pl, pu] = kind === "winsor995" ? [0.005, 0.995] : [0, 1];
    const lo = cols.map((c) => q(c, pl)), hi = cols.map((c) => q(c, pu));
    const mean = cols.map((c, k) => c.reduce((a, x) => a + Math.min(Math.max(x, lo[k]), hi[k]), 0) / c.length);
    const sd = cols.map((c, k) => Math.sqrt(c.reduce((a, x) => a + (Math.min(Math.max(x, lo[k]), hi[k]) - mean[k]) ** 2, 0) / c.length));
    sc = { lo, hi, mean, sd, raw: cols };
  }
  scaleMemo.set(key, sc);
  return sc;
}
const pct = new Map<string, number[]>();
function clipBound(season: number, kind: Variant["gameClip"], k: number, upper: boolean): number {
  const sc = scaleOf(season, "winsor99");
  if (kind === "p99") return upper ? sc.hi[k] : sc.lo[k];
  const p = kind === "p995" ? 0.005 : 0.001;
  const key = `${season}${kind}`;
  let b = pct.get(key);
  if (!b) {
    b = sc.raw.flatMap((c) => [q(c, p), q(c, 1 - p)]);
    pct.set(key, b);
  }
  return upper ? b[2 * k + 1] : b[2 * k];
}
const shape = (z: number, v: Variant) => {
  let x = z;
  if (v.soft != null && Math.abs(x) > v.soft) x = Math.sign(x) * (v.soft + Math.log(1 + Math.abs(x) - v.soft));
  if (v.zcap != null) x = Math.max(-v.zcap, Math.min(v.zcap, x));
  return x;
};

export interface Cand { playerId: string; season: number; team: string; name: string; raw: number[]; z: number[] }
const candMemo = new Map<string, Cand[]>();
export function candidates(v: Variant): Cand[] {
  const key = `${v.seasonScale}|${v.soft}|${v.zcap}`;
  const hit = candMemo.get(key);
  if (hit) return hit;
  const out: Cand[] = [];
  for (const r of pool.rows) {
    const season = r[1] as number;
    const raw = IDX.map((j) => r[6 + j] as number | null);
    if (raw.some((x) => x == null || !Number.isFinite(x))) continue;
    const sc = scaleOf(season, v.seasonScale);
    const z = (raw as number[]).map((x, k) => {
      const c = Math.min(Math.max(x, sc.lo[k]), sc.hi[k]);
      return shape(sc.sd[k] > 0 ? (c - sc.mean[k]) / sc.sd[k] : 0, v);
    });
    out.push({ playerId: r[0] as string, season, team: r[2] as string, name: r[3] as string, raw: raw as number[], z });
  }
  candMemo.set(key, out);
  return out;
}

export interface Prof { raw: number[]; z: number[]; zUncapped: number[]; capped: boolean[]; variance: number[]; weight: number[]; refSeason: number; sampling: number[] }
const plays = (b: GameInput["player"]) => b.fga + 0.44 * b.fta + b.tov;

export function profile(g: GameInput, v: Variant, gameSeason: number): Prof | null {
  const { player: p, team: t, opp: o } = g;
  const el = DEFAULT_PARAMS.eligibility;
  if (!(p.min >= el.minMinutes) || !(plays(p) >= el.minPlays) || !(p.fga >= el.minFga)) return null;
  const poss = possessions(t, o);
  if (!(t.min > 0 && poss > 0 && t.fgm > 0 && t.reb + o.reb > 0 && o.fga - o.fg3a > 0)) return null;
  const ref = v.gameRef === "latest" ? REFERENCE_SEASON : Math.max(1997, Math.min(REFERENCE_SEASON, gameSeason));
  const sc = scaleOf(ref, v.seasonScale);
  const share = p.min / (t.min / 5);
  const possOn = poss * share, playsOn = plays(t) * share;
  const astOpp = Math.max(1, share * t.fgm - p.fgm), rebOpp = (t.reb + o.reb) * share, blkOpp = (o.fga - o.fg3a) * share;
  const tsa = p.fga + 0.44 * p.fta;
  const raw = [(100 * p.pts) / possOn, (100 * plays(p)) / playsOn, p.pts / (2 * tsa), p.fta / p.fga, p.fg3a / p.fga, (100 * p.ast) / astOpp, (100 * p.tov) / plays(p), (100 * p.reb) / rebOpp, (100 * p.stl) / possOn, (100 * p.blk) / blkOpp];
  // Sampling variance: identical to production (priors from the reference season's mean).
  const K = 3, m = (k: number) => sc.mean[k];
  const sm = (c: number, n: number, pr: number) => (c + K * pr) / (n + K);
  const binom = (c: number, n: number, pr: number) => { const qq = Math.min(0.97, Math.max(0.03, sm(c, n, pr))); return (qq * (1 - qq)) / Math.max(n, 1); };
  const pois = (c: number, n: number, pr: number) => Math.max(sm(c, n, pr), 0.01) / Math.max(n, 1);
  const vr = [
    2.2 * (p.pts + (K * m(0)) / 100) * (100 / possOn) ** 2,
    1e4 * binom(plays(p), playsOn, m(1) / 100),
    1.1 / 4 / Math.max(tsa, 1),
    pois(p.fta, p.fga, m(3)),
    binom(p.fg3a, p.fga, m(4)),
    1e4 * binom(p.ast, astOpp, m(5) / 100),
    1e4 * binom(p.tov, plays(p), m(6) / 100),
    1e4 * binom(p.reb, rebOpp, m(7) / 100),
    1e4 * pois(p.stl, possOn, m(8) / 100),
    1e4 * binom(p.blk, blkOpp, m(9) / 100),
  ];
  const z: number[] = [], zu: number[] = [], capped: boolean[] = [], variance: number[] = [], sampling: number[] = [];
  GAME_FEATURES.forEach((f: GameFeature, k) => {
    const lo = v.gameClip === "none" ? -Infinity : clipBound(ref, v.gameClip, k, false);
    const hi = v.gameClip === "none" ? Infinity : clipBound(ref, v.gameClip, k, true);
    // The scale's own winsor bound also caps the game when the game clip is "p99" (production).
    const c = Math.min(Math.max(raw[k], lo), hi);
    capped.push(c !== raw[k]);
    z.push(shape(sc.sd[k] > 0 ? (c - sc.mean[k]) / sc.sd[k] : 0, v));
    zu.push(sc.sd[k] > 0 ? (raw[k] - sc.mean[k]) / sc.sd[k] : 0);
    sampling.push(vr[k] / sc.sd[k] ** 2);
    variance.push((DEFAULT_PARAMS.scale[f] ?? 1) * (vr[k] / sc.sd[k] ** 2) + (DEFAULT_PARAMS.tau2[f] ?? 0));
  });
  const inv = variance.map((x) => 1 / x), tot = inv.reduce((a, b) => a + b, 0);
  return { raw, z, zUncapped: zu, capped, variance, weight: inv.map((x) => x / tot), refSeason: ref, sampling };
}

export function dist(g: Prof, c: Cand): number {
  let d = 0;
  for (let k = 0; k < NF; k++) d += (g.z[k] - c.z[k]) ** 2 / g.variance[k];
  return d;
}
export function contributions(g: Prof, c: Cand): number[] {
  return g.z.map((z, k) => (z - c.z[k]) ** 2 / g.variance[k]);
}

/** Ranked seasons, one per historical player, excluding a player. */
export function ranked(g: Prof, cands: Cand[], exclude: string | null, n = 5) {
  const s = cands.filter((c) => c.playerId !== exclude).map((c) => ({ c, d: dist(g, c) })).sort((a, b) => a.d - b.d);
  const seen = new Set<string>(), out: { c: Cand; d: number; rank: number }[] = [];
  for (let i = 0; i < s.length && out.length < n; i++) {
    if (seen.has(s[i].c.playerId)) continue;
    seen.add(s[i].c.playerId);
    out.push({ ...s[i], rank: i + 1 });
  }
  return { top: out, all: s };
}

/** Percentile from own-season distance quantiles (production's styleResemblance with a given table). */
export function resemblanceFrom(qs: number[], d: number): number {
  const n = qs.length - 1;
  let f: number;
  if (d <= qs[0]) f = 0;
  else if (d >= qs[n]) f = 1;
  else {
    let i = 0;
    while (i < n && qs[i + 1] < d) i++;
    const span = qs[i + 1] - qs[i];
    f = (i + (span > 0 ? (d - qs[i]) / span : 0)) / n;
  }
  return Math.max(0, Math.min(99, Math.round(100 * (1 - f))));
}
export function quantiles(xs: number[]): number[] {
  const a = [...xs].sort((x, y) => x - y);
  return Array.from({ length: 101 }, (_, i) => a[Math.min(a.length - 1, Math.round((i / 100) * (a.length - 1)))]);
}
