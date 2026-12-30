/**
 * Deep comparison of how extreme values are handled, all on the era scale (game vs its own season's distribution).
 *
 * Methods
 *   clip99      hard cap: winsorize at the season's 1st/99th percentile (production clipping, era scale)
 *   zcap3/4     hard cap on the standardized value at ±3 / ±4
 *   none        no capping
 *   soft-c      soft compression of |z| beyond c: z' = c + log(1 + |z| - c)
 *   asinh       z' = asinh(z), smooth everywhere
 *   huber-k     no transform; robust loss on the noise-scaled gap r: r² up to k, then linear (2k|r| - k²)
 *   t-ν         no transform; Student-t loss (ν+1)·log(1 + r²/ν), ≈ r² for small gaps, heavy-tailed for large ones
 *
 * Fairness: every method gets its own noise model refit (r² = a·sampling + b per measure, least squares) and its own
 * percentile table, both on the calibration split. Settings (c, k, ν) are chosen on the TUNING split only and reported
 * on the TEST split.
 *   calibration  2025-26 games of players with an even hash (own-season distances)
 *   tuning       odd seasons 1999-2025 (random sample + exceptional games) + 2025-26 odd-hash players, even game hash
 *   test         even seasons 1998-2024 (random sample + exceptional games) + 2025-26 odd-hash players, odd game hash
 * Retrieval target: the player's own PREVIOUS season, ranked among every other player's season (never contains the game).
 */
import { test } from "vitest";
import fs from "node:fs";
import { GAME_FEATURES } from "@/lib/gameMatch/model";
import { pool, candidates, profile, type Variant, type Cand, type Prof } from "./engine";

const NF = 10;
type T = (z: number) => number;
type DT = (z: number) => number; // derivative, for the delta-method sampling variance
interface Method { key: string; family: string; scale: "winsor" | "raw"; t: T; dt: DT; loss: (r2: number) => number; robustFit?: boolean }
const id: T = (z) => z, one: DT = () => 1, sq = (r2: number) => r2;
const softT = (c: number): T => (z) => (Math.abs(z) <= c ? z : Math.sign(z) * (c + Math.log(1 + Math.abs(z) - c)));
const softD = (c: number): DT => (z) => (Math.abs(z) <= c ? 1 : 1 / (1 + Math.abs(z) - c));
const capT = (c: number): T => (z) => Math.max(-c, Math.min(c, z));
const capD = (c: number): DT => (z) => (Math.abs(z) < c ? 1 : 0);
const huber = (k: number) => (r2: number) => (r2 <= k * k ? r2 : 2 * k * Math.sqrt(r2) - k * k);
const tl = (nu: number) => (r2: number) => (nu + 1) * Math.log(1 + r2 / nu);
const METHODS: Method[] = [
  { key: "clip99", family: "hard cap", scale: "winsor", t: id, dt: one, loss: sq },
  { key: "zcap3", family: "hard cap", scale: "raw", t: capT(3), dt: capD(3), loss: sq },
  { key: "zcap4", family: "hard cap", scale: "raw", t: capT(4), dt: capD(4), loss: sq },
  { key: "none", family: "no cap", scale: "raw", t: id, dt: one, loss: sq },
  { key: "soft-2", family: "soft transform", scale: "raw", t: softT(2), dt: softD(2), loss: sq },
  { key: "soft-2.5", family: "soft transform", scale: "raw", t: softT(2.5), dt: softD(2.5), loss: sq },
  { key: "soft-3", family: "soft transform", scale: "raw", t: softT(3), dt: softD(3), loss: sq },
  { key: "asinh", family: "soft transform", scale: "raw", t: Math.asinh, dt: (z) => 1 / Math.sqrt(1 + z * z), loss: sq },
  { key: "huber-1.5", family: "robust loss", scale: "raw", t: id, dt: one, loss: huber(1.5) },
  { key: "huber-2", family: "robust loss", scale: "raw", t: id, dt: one, loss: huber(2) },
  { key: "huber-3", family: "robust loss", scale: "raw", t: id, dt: one, loss: huber(3) },
  { key: "t-3", family: "robust loss", scale: "raw", t: id, dt: one, loss: tl(3) },
  { key: "t-5", family: "robust loss", scale: "raw", t: id, dt: one, loss: tl(5) },
  { key: "t-10", family: "robust loss", scale: "raw", t: id, dt: one, loss: tl(10) },
  // Same robust losses with the scale fitted robustly (top 2.5% of squared gaps per measure left out of the fit), so the
  // heavy tails are handled by the loss instead of being absorbed into a larger variance.
  { key: "huber-1.5r", family: "robust loss, robust scale", scale: "raw", t: id, dt: one, loss: huber(1.5), robustFit: true },
  { key: "huber-2r", family: "robust loss, robust scale", scale: "raw", t: id, dt: one, loss: huber(2), robustFit: true },
  { key: "t-3r", family: "robust loss, robust scale", scale: "raw", t: id, dt: one, loss: tl(3), robustFit: true },
  { key: "t-5r", family: "robust loss, robust scale", scale: "raw", t: id, dt: one, loss: tl(5), robustFit: true },
  { key: "t-10r", family: "robust loss, robust scale", scale: "raw", t: id, dt: one, loss: tl(10), robustFit: true },
].filter((m) => !process.env.ONLY || process.env.ONLY.split(",").includes(m.key));
const V_WINSOR: Variant = { key: "era", label: "", gameRef: "era", gameClip: "p99", seasonScale: "winsor99" };
const V_RAW: Variant = { key: "era_raw", label: "", gameRef: "era", gameClip: "none", seasonScale: "raw" };

const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const byName = new Map<string, Map<string, number[]>>();
for (const r of pool.rows) { const n = norm(r[3] as string); const m = byName.get(n) ?? byName.set(n, new Map()).get(n)!; (m.get(r[0] as string) ?? m.set(r[0] as string, []).get(r[0] as string)!).push(r[1] as number); }
const brOf = (g: any) => { if (g.brId) return g.brId; const m = byName.get(norm(g.name ?? "")); if (!m) return null; const ids = [...m.entries()].filter(([, ss]) => ss.some((s) => Math.abs(s - g.season) <= 2)).map(([id]) => id); return ids.length === 1 ? ids[0] : null; };
const all: any[] = [];
for (let s = 1997; s <= 2026; s++) for (const g of JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"))) { g.br = brOf(g); if (g.br) all.push(g); }

const td = (b: any) => [b.pts, b.reb, b.ast, b.stl, b.blk].filter((x: number) => x >= 10).length >= 3;
const CATS: Record<string, (g: any) => boolean> = {
  ordinary: (g) => g.tags.sample || g.tags.full,
  "50+ pts": (g) => g.input.player.pts >= 50,
  "triple-double": (g) => td(g.input.player),
  "20+ reb": (g) => g.input.player.reb >= 20,
  "15+ ast": (g) => g.input.player.ast >= 15,
};
const EXC = ["50+ pts", "triple-double", "20+ reb", "15+ ast"];

// Splits
const isCal = (g: any) => g.season === 2026 && g.tags.full && h(g.br) % 2 === 0;
const split = (g: any): "tune" | "test" | null => {
  if (g.season === 2026) return h(g.br) % 2 === 1 && g.tags.full ? (h(g.gameId) % 2 === 0 ? "tune" : "test") : null;
  if (g.season < 1998) return null;
  return g.season % 2 === 1 ? "tune" : "test";
};

// Candidate matrices per scale
const CANDS: Record<string, Cand[]> = { winsor: candidates(V_WINSOR), raw: candidates(V_RAW) };
const own = (scale: string) => { const m = new Map<string, number>(); CANDS[scale].forEach((c, i) => m.set(c.playerId + c.season, i)); return m; };
const OWN = { winsor: own("winsor"), raw: own("raw") };
const ZT = new Map<string, Float64Array>(); // method -> N*NF transformed candidate z
const PID: Record<string, string[]> = { winsor: CANDS.winsor.map((c) => c.playerId), raw: CANDS.raw.map((c) => c.playerId) };
for (const m of METHODS) {
  const C = CANDS[m.scale], a = new Float64Array(C.length * NF);
  C.forEach((c, i) => { for (let k = 0; k < NF; k++) a[i * NF + k] = m.t(c.z[k]); });
  ZT.set(m.key, a);
}
// Game profiles (era scale) cached per scale
const PROF = { winsor: new Map<any, Prof | null>(), raw: new Map<any, Prof | null>() };
const prof = (g: any, scale: "winsor" | "raw") => { const c = PROF[scale]; if (!c.has(g)) c.set(g, profile(g.input, scale === "winsor" ? V_WINSOR : V_RAW, g.season)); return c.get(g)!; };

interface GZ { z: Float64Array; v: Float64Array }
function gameZ(m: Method, p: Prof, fit: { a: number[]; b: number[] }): GZ {
  const z = new Float64Array(NF), v = new Float64Array(NF);
  for (let k = 0; k < NF; k++) { z[k] = m.t(p.z[k]); v[k] = fit.a[k] * p.sampling[k] * m.dt(p.z[k]) ** 2 + fit.b[k]; }
  return { z, v };
}
function distTo(m: Method, g: GZ, A: Float64Array, i: number) {
  let d = 0; const o = i * NF;
  for (let k = 0; k < NF; k++) { const r = g.z[k] - A[o + k]; d += m.loss((r * r) / g.v[k]); }
  return d;
}
const contribs = (m: Method, g: GZ, A: Float64Array, i: number) => Array.from({ length: NF }, (_, k) => { const r = g.z[k] - A[i * NF + k]; return m.loss((r * r) / g.v[k]); });
const quant = (xs: number[]) => { const a = [...xs].sort((x, y) => x - y); return Array.from({ length: 101 }, (_, i) => a[Math.min(a.length - 1, Math.round((i / 100) * (a.length - 1)))]); };
const pctOf = (qs: number[], d: number) => { const n = 100; if (d <= qs[0]) return 99; if (d >= qs[n]) return 0; let i = 0; while (i < n && qs[i + 1] < d) i++; const sp = qs[i + 1] - qs[i]; const f = (i + (sp > 0 ? (d - qs[i]) / sp : 0)) / n; return Math.max(0, Math.min(99, Math.round(100 * (1 - f)))); };
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
const r3 = (x: number) => Math.round(x * 1000) / 1000;

// Simple parametric resample of one box line (stability check).
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pois = (l: number, u: () => number) => { if (l <= 0) return 0; if (l > 40) return Math.max(0, Math.round(l + Math.sqrt(l) * Math.sqrt(-2 * Math.log(u() || 1e-9)) * Math.cos(2 * Math.PI * u()))); let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= u(); } while (p > L); return k - 1; };
const binom = (n: number, p: number, u: () => number) => { let k = 0; for (let i = 0; i < n; i++) if (u() < p) k++; return k; };
function resample(inp: any, u: () => number) {
  const p = { ...inp.player }, t = { ...inp.team };
  const fga = Math.max(8, pois(p.fga, u)), fg3a = binom(fga, p.fga ? p.fg3a / p.fga : 0, u);
  const fg2a = fga - fg3a, fg2m = binom(fg2a, fg2a ? (p.fgm - p.fg3m) / Math.max(1, p.fga - p.fg3a) : 0, u), fg3m = binom(fg3a, p.fg3a ? p.fg3m / p.fg3a : 0, u);
  const fta = pois(p.fta, u), ftm = binom(fta, p.fta ? p.ftm / p.fta : 0, u);
  const q: any = { ...p, fga, fg3a, fgm: fg2m + fg3m, fg3m, fta, ftm, pts: 2 * fg2m + 3 * fg3m + ftm, oreb: pois(p.oreb, u), dreb: pois(p.dreb, u), ast: pois(p.ast, u), tov: pois(p.tov, u), stl: pois(p.stl, u), blk: pois(p.blk, u) };
  q.reb = q.oreb + q.dreb;
  for (const k of ["pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk"]) t[k] = Math.max(q[k], inp.team[k] - p[k] + q[k]);
  return { player: q, team: t, opp: inp.opp };
}

test("deep comparison", () => {
  const out: any = { splits: {}, methods: {}, residualTails: {} };
  const calG = all.filter(isCal);
  const tune = all.filter((g) => split(g) === "tune"), testG = all.filter((g) => split(g) === "test");
  out.splits = { calibration: calG.length, tuning: tune.length, test: testG.length };
  const maxRaw = GAME_FEATURES.map((_, k) => Math.max(...CANDS.raw.map((c) => c.raw[k])));
  for (const m of METHODS) {
    const A = ZT.get(m.key)!, O = OWN[m.scale], P = PID[m.scale];
    // ---- refit noise: r² = a·sampling_T + b (least squares, a,b ≥ small floor) on calibration games vs own season ----
    const rows: { r2: number[]; s: number[] }[] = [];
    for (const g of calG) { const p = prof(g, m.scale); const oi = O.get(g.br + 2026); if (!p || oi == null) continue; rows.push({ r2: Array.from({ length: NF }, (_, k) => (m.t(p.z[k]) - A[oi * NF + k]) ** 2), s: Array.from({ length: NF }, (_, k) => p.sampling[k] * m.dt(p.z[k]) ** 2) }); }
    const fit = { a: [] as number[], b: [] as number[] };
    for (let k = 0; k < NF; k++) {
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      const cut = m.robustFit ? [...rows.map((r) => r.r2[k])].sort((a, b) => a - b)[Math.floor(0.975 * (rows.length - 1))] : Infinity;
      for (const r of rows) { const x = r.s[k], y = r.r2[k]; if (y > cut) continue; n++; sx += x; sy += y; sxx += x * x; sxy += x * y; }
      let a = (n * sxy - sx * sy) / (n * sxx - sx * sx), b = (sy - a * sx) / n;
      if (!(a > 0.05)) { a = 0.05; b = (sy - a * sx) / n; }
      if (!(b > 0.02)) { b = 0.02; a = Math.max(0.05, (sxy - b * sx) / sxx); }
      fit.a.push(r3(a)); fit.b.push(r3(b));
    }
    // ---- percentile table (own-season distance on calibration games) ----
    const calD: number[] = [];
    for (const g of calG) { const p = prof(g, m.scale); const oi = O.get(g.br + 2026); if (!p || oi == null) continue; calD.push(distTo(m, gameZ(m, p, fit), A, oi)); }
    const qs = quant(calD);
    // residual tails (none only): standardized residuals on calibration games
    if (m.key === "none") {
      const tails = GAME_FEATURES.map(() => ({ n: 0, g2: 0, g3: 0, m4: 0 }));
      for (const g of calG) { const p = prof(g, "raw"); const oi = O.get(g.br + 2026); if (!p || oi == null) continue; const gz = gameZ(m, p, fit); for (let k = 0; k < NF; k++) { const r = (gz.z[k] - A[oi * NF + k]) / Math.sqrt(gz.v[k]); const t = tails[k]; t.n++; if (Math.abs(r) > 2) t.g2++; if (Math.abs(r) > 3) t.g3++; t.m4 += r ** 4; } }
      out.residualTails = Object.fromEntries(GAME_FEATURES.map((f, k) => [f, { over2: r3(tails[k].g2 / tails[k].n), over3: r3(tails[k].g3 / tails[k].n), meanR4: r3(tails[k].m4 / tails[k].n) }]));
    }
    // ---- evaluate a split ----
    const evalSplit = (games: any[], withBound: number | null) => {
      const res: any = {}; const bestD: number[] = [];
      const per: Record<string, { rank: number[]; pct: number[]; infl: number; pen: number; dom: number[]; agree: number[]; zero: number; n: number }> = {};
      for (const c of Object.keys(CATS)) per[c] = { rank: [], pct: [], infl: 0, pen: 0, dom: [], agree: [], zero: 0, n: 0 };
      for (const g of games) {
        const cats = Object.keys(CATS).filter((c) => CATS[c](g) && (c !== "ordinary" || !g.tags.outlier || g.tags.sample));
        if (!cats.length) continue;
        if (g.season === 2026 && cats.length === 1 && cats[0] === "ordinary" && h(g.gameId) % 3) continue; // thin current-season ordinary set
        const p = prof(g, m.scale); if (!p) continue;
        const gz = gameZ(m, p, fit);
        const ti = O.get(g.br + (g.season - 1));
        let best = Infinity, bi = -1, dt = ti != null ? distTo(m, gz, A, ti) : NaN, r = 1;
        for (let i = 0; i < P.length; i++) { if (P[i] === g.br) continue; const d = distTo(m, gz, A, i); if (d < best) { best = d; bi = i; } if (ti != null && d < dt) r++; }
        if (cats.includes("ordinary") && g.season === 2026) bestD.push(best);
        const pc = pctOf(qs, best);
        const ctb = contribs(m, gz, A, bi), tot = ctb.reduce((a, b) => a + b, 0);
        const rawP = p.raw, rawC = CANDS[m.scale][bi].raw;
        const hidden = [0, 1, 5, 7].some((k) => Math.abs(rawP[k] - rawC[k]) / Math.max(rawP[k], rawC[k]) >= 0.4);
        const agree = Array.from({ length: NF }, (_, k) => k).filter((k) => Math.abs(gz.z[k] - A[bi * NF + k]) <= Math.sqrt(gz.v[k])).length;
        for (const c of cats) {
          const s = per[c]; s.n++;
          if (ti != null) s.rank.push(r);
          s.pct.push(pc); s.dom.push(tot > 0 ? Math.max(...ctb) / tot : 0); s.agree.push(agree);
          if (pc >= 90 && hidden) s.infl++;
          if (withBound != null && best > withBound && ti != null && r <= 101) s.pen++;
          if (pc <= 2) s.zero++;
        }
      }
      for (const [c, s] of Object.entries(per)) {
        res[c] = { n: s.n, retrievalN: s.rank.length, top1: r3(s.rank.filter((x) => x <= 101).length / s.rank.length), top5: r3(s.rank.filter((x) => x <= 506).length / s.rank.length), medianRank: med(s.rank), mrr: r3(s.rank.reduce((a, x) => a + 1 / x, 0) / s.rank.length), medianPct: med(s.pct), inflated: r3(s.infl / s.n), penalized: r3(s.pen / s.n), nearZero: r3(s.zero / s.n), dominance: r3(med(s.dom)), agree: med(s.agree) };
      }
      return { res, bestD };
    };
    const tu = evalSplit(tune, null);
    const sb = [...tu.bestD].sort((a, b) => a - b), bound = sb[Math.floor(0.95 * (sb.length - 1))];
    const te = evalSplit(testG, bound);
    // calibration check on held-out 2025-26 players (own season) + eras (own season, test sample)
    const dec = Array(10).fill(0); let nd = 0; const eras: Record<string, number[]> = {};
    for (const g of all) {
      const oi = O.get(g.br + g.season); if (oi == null) continue;
      const held = g.season === 2026 && g.tags.full && h(g.br) % 2 === 1, samp = g.season < 2026 && g.tags.sample && split(g) === "test";
      if (!held && !samp) continue;
      const p = prof(g, m.scale); if (!p) continue;
      const pc = pctOf(qs, distTo(m, gameZ(m, p, fit), A, oi));
      if (held) { dec[Math.min(9, Math.floor(pc / 10))]++; nd++; }
      else { const e = g.season <= 2004 ? "1998-2004" : g.season <= 2012 ? "2006-2012" : g.season <= 2018 ? "2014-2018" : "2020-2024"; (eras[e] ??= []).push(pc); }
    }
    const decs = dec.map((x) => x / nd);
    out.methods[m.key] = {
      family: m.family, fit, qualityBound: r3(bound), qualityBoundPct: pctOf(qs, bound),
      calibration: { maxDecileError: r3(Math.max(...decs.map((x) => Math.abs(x - 0.1)))), deciles: decs.map(r3), eras: Object.fromEntries(Object.entries(eras).sort().map(([k, v]) => [k, { n: v.length, median: med(v), below10: r3(v.filter((x) => x < 10).length / v.length) }])) },
      tune: tu.res, test: te.res,
    };
    fs.writeFileSync(process.env.OUT ?? "research/game_match_audit/out-deep.json", JSON.stringify(out, null, 1));
    console.log("done", m.key);
  }
  // ---- stability (parametric resample) for every method, same games and seeds ----
  const stabGames = [...testG.filter((g) => g.tags.sample && !g.tags.outlier).filter((g) => h(g.gameId + g.br) % 40 === 0).slice(0, 80), ...testG.filter((g) => g.tags.outlier).filter((g) => h(g.gameId + g.br) % 12 === 0).slice(0, 80)];
  out.stability = { games: stabGames.length, reps: 15 };
  for (const m of METHODS) {
    const A = ZT.get(m.key)!, P = PID[m.scale];
    const fit = out.methods[m.key].fit;
    const top1 = (inp: any, season: number, br: string) => { const p = profile(inp, m.scale === "winsor" ? V_WINSOR : V_RAW, season); if (!p) return null; const gz = gameZ(m, p, fit); let best = Infinity, bi = -1; for (let i = 0; i < P.length; i++) { if (P[i] === br) continue; const d = distTo(m, gz, A, i); if (d < best) { best = d; bi = i; } } return P[bi]; };
    let same = 0, n = 0, sameO = 0, nO = 0;
    stabGames.forEach((g, gi) => {
      const base = top1(g.input, g.season, g.br); const u = rng(1000 + gi);
      for (let r = 0; r < 15; r++) { const t = top1(resample(g.input, u), g.season, g.br); if (t == null) continue; if (g.tags.outlier) { nO++; if (t === base) sameO++; } else { n++; if (t === base) same++; } }
    });
    out.methods[m.key].stability = { ordinarySameTopPlayer: r3(same / n), exceptionalSameTopPlayer: r3(sameO / nO) };
    fs.writeFileSync(process.env.OUT ?? "research/game_match_audit/out-deep.json", JSON.stringify(out, null, 1));
  }
});
