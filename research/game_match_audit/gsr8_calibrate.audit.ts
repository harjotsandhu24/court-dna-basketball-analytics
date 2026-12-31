/**
 * gsr-8 calibration: fits the production parameters of the method chosen in deep.audit.ts ("soft-2.5": era scale,
 * soft compression of |z| beyond 2.5 SD for the game and every season, noise refit) and validates the strength bands
 * and the near-tie rule on held-out data. Same splits and fitting code as deep.audit.ts.
 *
 *   calibration  2025-26 games of even-hash players -> noise fit (a, b) and the 101-point percentile table
 *   tuning       odd seasons + 2025-26 odd-hash players (even game hash) -> quality bound (95th pct of closest distance)
 *   test         even seasons + 2025-26 odd-hash players (odd game hash) -> band and near-tie validation (never used to fit)
 *
 * Writes research/game_match_audit/results/gsr8.json. The fitted block is copied into lib/gameMatch/calibration.json
 * and lib/gameMatch/model.ts must reproduce these distances exactly (tests/gameMatchGsr8.test.ts).
 */
import { test } from "vitest";
import fs from "node:fs";
import { pool, candidates, profile, type Variant, type Prof } from "./engine";

const NF = 10, C = 2.5;
const t = (z: number) => (Math.abs(z) <= C ? z : Math.sign(z) * (C + Math.log(1 + Math.abs(z) - C)));
const dt = (z: number) => (Math.abs(z) <= C ? 1 : 1 / (1 + Math.abs(z) - C));
const V: Variant = { key: "era_raw", label: "", gameRef: "era", gameClip: "none", seasonScale: "raw" };
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };

const byName = new Map<string, Map<string, number[]>>();
for (const r of pool.rows) { const n = norm(r[3] as string); const m = byName.get(n) ?? byName.set(n, new Map()).get(n)!; (m.get(r[0] as string) ?? m.set(r[0] as string, []).get(r[0] as string)!).push(r[1] as number); }
const brOf = (g: any) => { if (g.brId) return g.brId; const m = byName.get(norm(g.name ?? "")); if (!m) return null; const ids = [...m.entries()].filter(([, ss]) => ss.some((s) => Math.abs(s - g.season) <= 2)).map(([id]) => id); return ids.length === 1 ? ids[0] : null; };
const all: any[] = [];
for (let s = 1997; s <= 2026; s++) for (const g of JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"))) { g.br = brOf(g); if (g.br) all.push(g); }
const td = (b: any) => [b.pts, b.reb, b.ast, b.stl, b.blk].filter((x: number) => x >= 10).length >= 3;
const exceptional = (g: any) => g.input.player.pts >= 50 || td(g.input.player) || g.input.player.reb >= 20 || g.input.player.ast >= 15;
const isCal = (g: any) => g.season === 2026 && g.tags.full && h(g.br) % 2 === 0;
const split = (g: any): "tune" | "test" | null => {
  if (g.season === 2026) return h(g.br) % 2 === 1 && g.tags.full ? (h(g.gameId) % 2 === 0 ? "tune" : "test") : null;
  if (g.season < 1998) return null;
  return g.season % 2 === 1 ? "tune" : "test";
};

const CANDS = candidates(V);
const P = CANDS.map((c) => c.playerId);
const A = new Float64Array(CANDS.length * NF);
CANDS.forEach((c, i) => { for (let k = 0; k < NF; k++) A[i * NF + k] = t(c.z[k]); });
const OWN = new Map<string, number>(); CANDS.forEach((c, i) => OWN.set(c.playerId + c.season, i));
const PROF = new Map<any, Prof | null>();
const prof = (g: any) => { if (!PROF.has(g)) PROF.set(g, profile(g.input, V, g.season)); return PROF.get(g)!; };
interface GZ { z: Float64Array; v: Float64Array }
const gameZ = (p: Prof, fit: { a: number[]; b: number[] }): GZ => {
  const z = new Float64Array(NF), v = new Float64Array(NF);
  for (let k = 0; k < NF; k++) { z[k] = t(p.z[k]); v[k] = fit.a[k] * p.sampling[k] * dt(p.z[k]) ** 2 + fit.b[k]; }
  return { z, v };
};
const dist = (g: GZ, i: number) => { let d = 0; const o = i * NF; for (let k = 0; k < NF; k++) d += (g.z[k] - A[o + k]) ** 2 / g.v[k]; return d; };
const gapSE = (g: GZ, i: number, j: number) => { let s = 0; for (let k = 0; k < NF; k++) s += (A[i * NF + k] - A[j * NF + k]) ** 2 / g.v[k]; return 2 * Math.sqrt(s); };
/** The two closest DISTINCT players (one season each), excluding the game's own player. */
function top2(g: GZ, br: string) {
  const bestBy = new Map<string, { d: number; i: number }>();
  for (let i = 0; i < P.length; i++) { if (P[i] === br) continue; const d = dist(g, i); const b = bestBy.get(P[i]); if (!b || d < b.d) bestBy.set(P[i], { d, i }); }
  const s = [...bestBy.values()].sort((a, b) => a.d - b.d);
  return [s[0], s[1]];
}
const quant = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return Array.from({ length: 101 }, (_, i) => a[Math.min(a.length - 1, Math.round((i / 100) * (a.length - 1)))]); };
const pctOf = (qs: number[], d: number) => { const n = 100; if (d <= qs[0]) return 99; if (d >= qs[n]) return 0; let i = 0; while (i < n && qs[i + 1] < d) i++; const sp = qs[i + 1] - qs[i]; const f = (i + (sp > 0 ? (d - qs[i]) / sp : 0)) / n; return Math.max(0, Math.min(99, Math.round(100 * (1 - f)))); };

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const pois = (l: number, u: () => number) => { if (l <= 0) return 0; if (l > 40) return Math.max(0, Math.round(l + Math.sqrt(l) * Math.sqrt(-2 * Math.log(u() || 1e-9)) * Math.cos(2 * Math.PI * u()))); let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= u(); } while (p > L); return k - 1; };
const binom = (n: number, p: number, u: () => number) => { let k = 0; for (let i = 0; i < n; i++) if (u() < p) k++; return k; };
function resample(inp: any, u: () => number) {
  const p = { ...inp.player }, tm = { ...inp.team };
  const fga = Math.max(8, pois(p.fga, u)), fg3a = binom(fga, p.fga ? p.fg3a / p.fga : 0, u);
  const fg2a = fga - fg3a, fg2m = binom(fg2a, fg2a ? (p.fgm - p.fg3m) / Math.max(1, p.fga - p.fg3a) : 0, u), fg3m = binom(fg3a, p.fg3a ? p.fg3m / p.fg3a : 0, u);
  const fta = pois(p.fta, u), ftm = binom(fta, p.fta ? p.ftm / p.fta : 0, u);
  const q: any = { ...p, fga, fg3a, fgm: fg2m + fg3m, fg3m, fta, ftm, pts: 2 * fg2m + 3 * fg3m + ftm, oreb: pois(p.oreb, u), dreb: pois(p.dreb, u), ast: pois(p.ast, u), tov: pois(p.tov, u), stl: pois(p.stl, u), blk: pois(p.blk, u) };
  q.reb = q.oreb + q.dreb;
  for (const k of ["pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk"]) tm[k] = Math.max(q[k], inp.team[k] - p[k] + q[k]);
  return { player: q, team: tm, opp: inp.opp };
}

test("gsr-8 calibration and validation", () => {
  const out: any = {};
  const calG = all.filter(isCal), tune = all.filter((g) => split(g) === "tune"), testG = all.filter((g) => split(g) === "test");
  // ---- noise fit (identical to deep.audit.ts) ----
  const rows: { r2: number[]; s: number[] }[] = [];
  for (const g of calG) { const p = prof(g); const oi = OWN.get(g.br + 2026); if (!p || oi == null) continue; rows.push({ r2: Array.from({ length: NF }, (_, k) => (t(p.z[k]) - A[oi * NF + k]) ** 2), s: Array.from({ length: NF }, (_, k) => p.sampling[k] * dt(p.z[k]) ** 2) }); }
  const fit = { a: [] as number[], b: [] as number[] };
  for (let k = 0; k < NF; k++) {
    let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const r of rows) { const x = r.s[k], y = r.r2[k]; n++; sx += x; sy += y; sxx += x * x; sxy += x * y; }
    let a = (n * sxy - sx * sy) / (n * sxx - sx * sx), b = (sy - a * sx) / n;
    if (!(a > 0.05)) { a = 0.05; b = (sy - a * sx) / n; }
    if (!(b > 0.02)) { b = 0.02; a = Math.max(0.05, (sxy - b * sx) / sxx); }
    fit.a.push(r3(a)); fit.b.push(r3(b));
  }
  const calD: number[] = [];
  for (const g of calG) { const p = prof(g); const oi = OWN.get(g.br + 2026); if (!p || oi == null) continue; calD.push(dist(gameZ(p, fit), oi)); }
  const qs = quant(calD).map((x) => Math.round(x * 10000) / 10000);
  // ---- quality bound: 95th percentile of the closest distance, 2025-26 ordinary tuning games ----
  const bestD: number[] = [];
  for (const g of tune) { if (g.season !== 2026 || !(g.tags.sample || g.tags.full) || exceptional(g) || h(g.gameId) % 3) continue; const p = prof(g); if (!p) continue; bestD.push(top2(gameZ(p, fit), g.br)[0].d); }
  const sb = [...bestD].sort((a, b) => a - b), bound = sb[Math.floor(0.95 * (sb.length - 1))];
  // ---- held-out check of the percentile table: own-season percentiles of the OTHER half of 2025-26 players ----
  const held: number[] = [];
  const heldD: number[] = [];
  for (const g of all) { if (!(g.season === 2026 && g.tags.full && h(g.br) % 2 === 1)) continue; const p = prof(g); const oi = OWN.get(g.br + 2026); if (!p || oi == null) continue; const d = dist(gameZ(p, fit), oi); heldD.push(d); held.push(pctOf(qs, d)); }
  const dec = Array(10).fill(0); held.forEach((x) => dec[Math.min(9, Math.floor(x / 10))]++);
  const sd = [...heldD].sort((x, y) => x - y); let ks = 0;
  sd.forEach((d, i) => { let lo = 0, hi = 100; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (qs[m] <= d) lo = m; else hi = m; } const F = d <= qs[0] ? 0 : d >= qs[100] ? 1 : (lo + (d - qs[lo]) / Math.max(1e-12, qs[lo + 1] - qs[lo])) / 100; ks = Math.max(ks, Math.abs(F - (i + 1) / sd.length), Math.abs(F - i / sd.length)); });
  out.validation = { checkGames: held.length, checkDeciles: dec.map((x) => r3(x / held.length)), ksMaxDeviation: Math.round(ks * 1e4) / 1e4, ks95Critical: Math.round((1.36 / Math.sqrt(held.length)) * 1e4) / 1e4 };
  out.fit = { soft: C, a: fit.a, b: fit.b, quantiles: qs, maxDistance: r3(bound), maxDistancePct: pctOf(qs, bound), calibrationGames: calD.length, tuningGames: bestD.length };

  // ---- validation on the TEST split: closest match per game ----
  const ord = testG.filter((g) => (g.tags.sample || g.tags.full) && !exceptional(g) && !(g.season === 2026 && h(g.gameId) % 3));
  const exc = testG.filter(exceptional);
  const evalGames = [...ord.filter((g) => h(g.gameId + g.br) % 6 === 0), ...exc];
  const recs: any[] = [];
  for (const g of evalGames) {
    const p = prof(g); if (!p) continue;
    const gz = gameZ(p, fit); const [b1, b2] = top2(gz, g.br);
    const se = gapSE(gz, b1.i, b2.i);
    // Concrete agreement: measures within one game-noise SD, and the largest plain gap among the volume measures
    const agree = Array.from({ length: NF }, (_, k) => k).filter((k) => Math.abs(gz.z[k] - A[b1.i * NF + k]) <= Math.sqrt(gz.v[k])).length;
    const raw = p.raw, rc = CANDS[b1.i].raw;
    const volGap = Math.max(...[0, 1, 5, 7].map((k) => Math.abs(raw[k] - rc[k]) / Math.max(raw[k], rc[k], 1e-9)));
    const ti = OWN.get(g.br + (g.season - 1));
    let ownPct: number | null = null;
    if (ti != null) ownPct = pctOf(qs, dist(gz, ti));
    recs.push({ g, exc: exceptional(g), pct: pctOf(qs, b1.d), d1: b1.d, d2: b2.d, nearTieSE: (b2.d - b1.d) / se, top: P[b1.i], second: P[b2.i], agree, volGap, ownPct });
  }
  // stability under re-sampling of the box line (same rule as deep.audit.ts), for a subset
  const stab = recs.filter((r) => h(r.g.gameId + r.g.br) % 3 === 0).slice(0, 420);
  stab.forEach((r, gi) => {
    const u = rng(7000 + gi); let same = 0, n = 0, secondWins = 0;
    for (let rep = 0; rep < 12; rep++) {
      const q = profile(resample(r.g.input, u), V, r.g.season); if (!q) continue;
      const [x] = top2(gameZ(q, fit), r.g.br); n++;
      if (x && P[x.i] === r.top) same++; else if (x && P[x.i] === r.second) secondWins++;
    }
    r.stable = n ? same / n : null; r.secondWins = n ? secondWins / n : null;
  });
  // bands: candidate cut sets, reported per band
  const bandsOf = (cuts: number[]) => (p: number) => { const i = cuts.findIndex((c) => p >= c); return i < 0 ? cuts.length : i; };
  const CUTSETS: Record<string, number[]> = { "production 95/85/77": [95, 85, 77], "95/85/52 (fair = quality bound)": [95, 85, out.fit.maxDistancePct], "90/75/52": [90, 75, out.fit.maxDistancePct], "97/90/52": [97, 90, out.fit.maxDistancePct], "95/85/75/52 (fair 75-84, loosely similar 52-74)": [95, 85, 75, out.fit.maxDistancePct] };
  out.bands = {};
  for (const [name, cuts] of Object.entries(CUTSETS)) {
    const b = bandsOf(cuts); const rep: any = {};
    (cuts.length === 4 ? ["very close", "close", "fair", "loosely similar", "not close"] : ["very close", "close", "fair", "below fair"]).forEach((lab, i) => {
      const xs = recs.filter((r) => b(r.pct) === i), st = xs.filter((r) => r.stable != null);
      rep[lab] = { ordinaryShare: r3(xs.filter((r) => !r.exc).length / recs.filter((r) => !r.exc).length), exceptionalShare: r3(xs.filter((r) => r.exc).length / recs.filter((r) => r.exc).length), medianMeasuresWithinNoise: med(xs.map((r) => r.agree)), volumeGap40Share: r3(xs.filter((r) => r.volGap >= 0.4).length / Math.max(1, xs.length)), sameTopAfterResample: st.length ? r3(st.reduce((a, r) => a + r.stable, 0) / st.length) : null, n: xs.length };
    });
    out.bands[name] = rep;
  }
  // near-ties: how often the runner-up wins on re-sampling, by its gap in standard errors
  const BINS = [[0, 0.25], [0.25, 0.5], [0.5, 1], [1, 2], [2, 99]];
  out.nearTies = BINS.map(([lo, hi]) => { const xs = stab.filter((r) => r.secondWins != null && r.nearTieSE >= lo && r.nearTieSE < hi); return { gapSE: `${lo}-${hi === 99 ? "+" : hi}`, games: xs.length, runnerUpComesOutClosest: xs.length ? r3(xs.reduce((a, r) => a + r.secondWins, 0) / xs.length) : null, topStays: xs.length ? r3(xs.reduce((a, r) => a + r.stable, 0) / xs.length) : null }; });
  out.nearTieShare = { within05: r3(recs.filter((r) => r.nearTieSE < 0.5).length / recs.length) };
  out.testGames = { ordinary: recs.filter((r) => !r.exc).length, exceptional: recs.filter((r) => r.exc).length, stabilitySubset: stab.length };
  out.medianClosestPct = { ordinary: med(recs.filter((r) => !r.exc).map((r) => r.pct)), exceptional: med(recs.filter((r) => r.exc).map((r) => r.pct)) };
  fs.writeFileSync("research/game_match_audit/results/gsr8.json", JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...out, fit: { ...out.fit, quantiles: "[101]" } }, null, 1));
}, 3_600_000);
