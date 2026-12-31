/**
 * Historical-match rarity research (owner brief, Dec 30 2026, section 3). Research only: the production model is not
 * changed. Question: can "how hard is this game to compare with any past season" be measured per game, reliably?
 *
 * Quantity studied: D1 = the exact production distance from a game to its closest qualified season (lib/gameMatch/model.ts
 * gameProfile + distance over candidatesFrom(pool), one season per player, the game's own player excluded exactly as
 * production does via lib/live/data/historical-bridge.json). Rarity(d) = share of qualifying games whose D1 >= d.
 *
 * Reference population: the random 4% sample of qualifying player games of every season 1996-97..2025-26 (tags.sample:
 * deterministic hash, drawn before any modelling; extracted with the production box-score completeness rules, so an
 * incomplete box is never in it). Excluded: the 2025-26 players whose games fitted the noise terms and the percentile
 * table (even player hash), and every game whose own player cannot be excluded (no bridge entry), so no game is ever
 * compared with its own season. The sample is split in two by a hash of game and player: A builds the table, B checks it.
 *
 * Writes research/game_match_audit/results/rarity.json.
 */
import { test } from "vitest";
import fs from "node:fs";
import poolJson from "@/lib/gameMatch/pool.json";
import bridge from "@/lib/live/data/historical-bridge.json";
import { candidatesFrom, distance, gameProfile, GAME_FEATURES, MAX_DISTANCE, poolExtremes, styleResemblance, type GameInput, type Pool } from "@/lib/gameMatch/model";

const pool = poolJson as unknown as Pool;
const BR = (bridge as unknown as { map: Record<string, string[]> }).map;
const CANDS = candidatesFrom(pool);
const EXT = poolExtremes(CANDS);
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;

/** Closest distance and the season, excluding the game's own player (production rule). */
function closest(input: GameInput, season: number, own: string | null) {
  const p = gameProfile(input, pool, undefined, season);
  if (!p.eligible) return null;
  let d = Infinity, who = "";
  for (const c of CANDS) { if (c.playerId === own) continue; const x = distance(p, c); if (x < d) { d = x; who = `${c.playerId}:${c.season}`; } }
  const beyond = GAME_FEATURES.map((f, k) => p.raw[f] > EXT.max[k] ? "high" : p.raw[f] < EXT.min[k] ? "low" : null);
  return { d, who, beyond, raw: GAME_FEATURES.map((f) => p.raw[f]) };
}
const wilson = (k: number, n: number) => { const z = 1.96, p = k / n, den = 1 + (z * z) / n, c = (p + (z * z) / (2 * n)) / den, w = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den; return [r4(Math.max(0, c - w)), r4(Math.min(1, c + w))]; };
const gameScore = (b: GameInput["player"]) => b.pts + 0.4 * b.fgm - 0.7 * b.fga - 0.4 * (b.fta - b.ftm) + 0.7 * b.oreb + 0.3 * b.dreb + b.stl + 0.7 * b.ast + 0.7 * b.blk - b.tov;

// Box re-sampling, the same scheme as gsr8_calibrate.audit.ts (how precisely one game pins down its own rarity).
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const pois = (l: number, u: () => number) => { if (l <= 0) return 0; if (l > 40) return Math.max(0, Math.round(l + Math.sqrt(l) * Math.sqrt(-2 * Math.log(u() || 1e-9)) * Math.cos(2 * Math.PI * u()))); let k = 0, p = 1; const L = Math.exp(-l); do { k++; p *= u(); } while (p > L); return k - 1; };
const binom = (n: number, p: number, u: () => number) => { let k = 0; for (let i = 0; i < n; i++) if (u() < p) k++; return k; };
function resample(inp: any, u: () => number): GameInput {
  const p = { ...inp.player }, tm = { ...inp.team };
  const fga = Math.max(8, pois(p.fga, u)), fg3a = binom(fga, p.fga ? p.fg3a / p.fga : 0, u);
  const fg2a = fga - fg3a, fg2m = binom(fg2a, fg2a ? (p.fgm - p.fg3m) / Math.max(1, p.fga - p.fg3a) : 0, u), fg3m = binom(fg3a, p.fg3a ? p.fg3m / p.fg3a : 0, u);
  const fta = pois(p.fta, u), ftm = binom(fta, p.fta ? p.ftm / p.fta : 0, u);
  const q: any = { ...p, fga, fg3a, fgm: fg2m + fg3m, fg3m, fta, ftm, pts: 2 * fg2m + 3 * fg3m + ftm, oreb: pois(p.oreb, u), dreb: pois(p.dreb, u), ast: pois(p.ast, u), tov: pois(p.tov, u), stl: pois(p.stl, u), blk: pois(p.blk, u) };
  q.reb = q.oreb + q.dreb;
  for (const k of ["pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk"]) tm[k] = Math.max(q[k], inp.team[k] - p[k] + q[k]);
  return { player: q, team: tm, opp: inp.opp };
}

test("historical-match rarity", async () => {
  const out: any = { maxDistance: MAX_DISTANCE };
  const all: any[] = [];
  for (let s = 1997; s <= 2026; s++) for (const g of JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"))) all.push(g);
  const excluded = { calibration: 0, noBridge: 0, ineligible: 0 };
  const ref: any[] = [];
  for (const g of all) {
    if (!g.tags.sample) continue;
    const own = BR[g.nbaId]?.[0] ?? null;
    if (g.season === 2026 && own && h(own) % 2 === 0) { excluded.calibration++; continue; }
    if (!own) { excluded.noBridge++; continue; }
    const r = closest(g.input, g.season, own);
    if (!r) { excluded.ineligible++; continue; }
    const b = g.input.player;
    ref.push({ season: g.season, type: g.type, min: b.min, fga: b.fga, gs: gameScore(b), ts: b.pts / (2 * (b.fga + 0.44 * b.fta)), exc: b.pts >= 50 || [b.pts, b.reb, b.ast, b.stl, b.blk].filter((x: number) => x >= 10).length >= 3 || b.reb >= 20 || b.ast >= 15, d: r.d, beyond: r.beyond, half: h(g.gameId + g.nbaId) % 2 ? "B" : "A", key: `${g.gameId}|${g.nbaId}`, input: g.input, own });
  }
  out.population = { games: ref.length, A: ref.filter((r) => r.half === "A").length, B: ref.filter((r) => r.half === "B").length, excluded, seasons: "1996-97 to 2025-26 (4% random sample of qualifying games)" };
  const A = ref.filter((r) => r.half === "A").map((r) => r.d).sort((a, b) => a - b);
  const B = ref.filter((r) => r.half === "B");
  const thrA = (share: number) => A[Math.min(A.length - 1, Math.floor((1 - share) * A.length))];
  // 1. Split-half reproducibility of the tail
  out.splitHalf = [0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002].map((share) => { const t = thrA(share), k = B.filter((r) => r.d >= t).length; return { tableShare: share, threshold: r4(t), checkShare: r4(k / B.length), checkCI: wilson(k, B.length), checkCount: k }; });
  // Where the existing quality bound sits in this population
  const kb = ref.filter((r) => r.d > MAX_DISTANCE).length;
  out.qualityBound = { shareBeyond: r4(kb / ref.length), ci: wilson(kb, ref.length), ordinaryShare: r4(ref.filter((r) => !r.exc && r.d > MAX_DISTANCE).length / ref.filter((r) => !r.exc).length), exceptionalShare: r4(ref.filter((r) => r.exc && r.d > MAX_DISTANCE).length / Math.max(1, ref.filter((r) => r.exc).length)), exceptionalGames: ref.filter((r) => r.exc).length };
  // 2. Strata: is the same distance equally rare in every era, minutes and volume band?
  const all5 = thrA(0.05), all1 = thrA(0.01);
  const strata: Record<string, (r: any) => string> = {
    era: (r) => (r.season <= 2004 ? "1997-2004" : r.season <= 2012 ? "2005-2012" : r.season <= 2019 ? "2013-2019" : "2020-2026"),
    minutes: (r) => (r.min < 28 ? "20-27" : r.min < 36 ? "28-35" : "36+"),
    shots: (r) => (r.fga < 13 ? "8-12 FGA" : r.fga < 20 ? "13-19 FGA" : "20+ FGA"),
    type: (r) => (/play/i.test(r.type) ? "playoffs" : "regular"),
    performance: (r) => (r.gs < 8 ? "Game Score <8" : r.gs < 16 ? "8-15.9" : r.gs < 24 ? "16-23.9" : "24+"),
  };
  out.strata = {};
  for (const [name, f] of Object.entries(strata)) {
    const groups = new Map<string, any[]>(); for (const r of ref) { const k = f(r); (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
    out.strata[name] = [...groups.entries()].sort().map(([k, xs]) => { const k5 = xs.filter((r) => r.d >= all5).length, k1 = xs.filter((r) => r.d >= all1).length; return { group: k, games: xs.length, beyond5pct: r4(k5 / xs.length), ci5: wilson(k5, xs.length), beyond1pct: r4(k1 / xs.length), ci1: wilson(k1, xs.length) }; });
  }
  // 3. Weak matches are not the same as great games: performance of games past the quality bound
  const weak = ref.filter((r) => r.d > MAX_DISTANCE), medGS = [...ref.map((r) => r.gs)].sort((a, b) => a - b)[ref.length >> 1];
  out.weakVsPerformance = { weakGames: weak.length, shareBelowMedianGameScore: r4(weak.filter((r) => r.gs < medGS).length / weak.length), shareTSBelow45: r4(weak.filter((r) => r.ts < 0.45).length / weak.length), medianGameScoreAll: r4(medGS) };
  // 4. Precision of a single game's rarity: re-sample the box line (sampling noise only) and recompute rarity
  const rarityOf = (d: number) => { let lo = 0, hi = A.length; while (lo < hi) { const m = (lo + hi) >> 1; if (A[m] < d) lo = m + 1; else hi = m; } return (A.length - lo) / A.length; };
  const tailGames = B.filter((r) => r.d > MAX_DISTANCE).slice(0, 80);
  out.precision = tailGames.map((r, gi) => {
    const u = rng(9100 + gi), rs: number[] = [];
    for (let rep = 0; rep < 40; rep++) { const c = closest(resample(r.input, u), r.season, r.own); if (c) rs.push(rarityOf(c.d)); }
    rs.sort((a, b) => a - b);
    return { rarity: r4(rarityOf(r.d)), p10: r4(rs[Math.floor(0.1 * (rs.length - 1))]), p50: r4(rs[rs.length >> 1]), p90: r4(rs[Math.floor(0.9 * (rs.length - 1))]) };
  });

  // 6. Quality bound by era, and the typical game's closest-match percentile (checks claims shown on the site)
  const eraOf = (s: number) => (s <= 2004 ? "1997-2004" : s <= 2012 ? "2005-2012" : s <= 2019 ? "2013-2019" : s <= 2025 ? "2020-2025" : "2025-26");
  const eg = new Map<string, any[]>(); for (const r of ref) { const k = eraOf(r.season); (eg.get(k) ?? eg.set(k, []).get(k)!).push(r); }
  out.qualityBoundByEra = [...eg.entries()].sort().map(([k, xs]) => { const n = xs.filter((r) => r.d > MAX_DISTANCE).length; return { era: k, games: xs.length, shareBeyond: r4(n / xs.length), ci: wilson(n, xs.length), ordinaryShare: r4(xs.filter((r) => !r.exc && r.d > MAX_DISTANCE).length / Math.max(1, xs.filter((r) => !r.exc).length)) }; });
  const pcts = ref.map((r) => styleResemblance(r.d) ?? 0).sort((a, b) => a - b);
  out.typicalClosestPercentile = { median: pcts[pcts.length >> 1], ordinaryMedian: ref.filter((r) => !r.exc).map((r) => styleResemblance(r.d) ?? 0).sort((a, b) => a - b)[ref.filter((r) => !r.exc).length >> 1] };
  // 7. How often a single game lies outside every qualified season's range on each measure (is "beyond the range" rare?)
  out.beyondFrequency = GAME_FEATURES.map((f, k) => ({ feature: f, high: r4(ref.filter((r) => r.beyond[k] === "high").length / ref.length), low: r4(ref.filter((r) => r.beyond[k] === "low").length / ref.length) }));
  out.anyBeyond = r4(ref.filter((r) => r.beyond.some(Boolean)).length / ref.length);
  // 8. Conservative tiers: the largest distance thresholds whose share's 95% upper bound stays under 1 in 40 and 1 in 100
  const full = ref.map((r) => r.d).sort((a, b) => a - b), N = full.length;
  const tierAt = (cap: number) => { for (let i = 0; i < N; i++) { const k = N - i; if (wilson(k, N)[1] < cap) return { threshold: r4(full[i]), share: r4(k / N), ci: wilson(k, N), games: k }; } return null; };
  out.tiers = { under1in40: tierAt(1 / 40), under1in100: tierAt(1 / 100), under1in200: tierAt(1 / 200) };
  // 9. The latest season in full (held-out players only): do the tier thresholds hold for current games?
  const cur: number[] = [];
  for (const g of all) { if (!(g.season === 2026 && g.tags.full)) continue; const own = BR[g.nbaId]?.[0]; if (!own || h(own) % 2 === 0) continue; const r = closest(g.input, 2026, own); if (r) cur.push(r.d); }
  const curAt = (t: number) => { const k = cur.filter((d) => d >= t).length; return { share: r4(k / cur.length), ci: wilson(k, cur.length), games: k }; };
  out.latestSeasonCheck = { games: cur.length, beyondQualityBound: curAt(MAX_DISTANCE + 1e-9), under1in40: out.tiers.under1in40 && curAt(out.tiers.under1in40.threshold), under1in100: out.tiers.under1in100 && curAt(out.tiers.under1in100.threshold), under1in200: out.tiers.under1in200 && curAt(out.tiers.under1in200.threshold) };
  // 10. Thresholds that hold in BOTH populations (all eras and the latest full season): 95% upper bound under the cap
  const curS = [...cur].sort((a, b) => a - b);
  const safeAt = (cap: number) => { for (let i = 0; i < N; i++) { const t = full[i]; const k = N - i, kc = curS.filter((d) => d >= t).length; if (wilson(k, N)[1] < cap && wilson(Math.max(kc, 0), curS.length)[1] < cap) return { threshold: r4(t), allEras: { share: r4(k / N), ci: wilson(k, N) }, latest: { share: r4(kc / curS.length), ci: wilson(kc, curS.length) } }; } return null; };
  out.safeTiers = { under1in20: safeAt(1 / 20), under1in100: safeAt(1 / 100) };
  out.qualityBoundUnder1in20 = { allEras: wilson(ref.filter((r) => r.d > MAX_DISTANCE).length, ref.length), latest: out.latestSeasonCheck.beyondQualityBound.ci };
  // 11. Weak-match games for the presentation check: poor performances, and ones with no rare out-of-range measure
  const rareHigh = out.beyondFrequency.filter((x: any) => x.high <= 0.02).map((x: any) => x.feature), rareLow = out.beyondFrequency.filter((x: any) => x.low <= 0.02).map((x: any) => x.feature);
  out.rareBeyond = { high: rareHigh, low: rareLow, rule: "a measure beyond every qualified season average in at most 2% of qualifying games" };
  const rareOf = (r: any) => GAME_FEATURES.filter((f, k) => (r.beyond[k] === "high" && rareHigh.includes(f)) || (r.beyond[k] === "low" && rareLow.includes(f)));
  out.weakExamples = ref.filter((r) => r.d > MAX_DISTANCE).map((r) => ({ key: r.key, season: r.season, gs: r4(r.gs), ts: r4(r.ts), d: r4(r.d), pct: styleResemblance(r.d), rare: rareOf(r), line: `${r.input.player.pts}p ${r.input.player.reb}r ${r.input.player.ast}a ${r.input.player.tov}to ${r.input.player.fgm}-${r.input.player.fga}` })).sort((a, b) => a.gs - b.gs);
  out.weakWithRare = r4(out.weakExamples.filter((x: any) => x.rare.length).length / out.weakExamples.length);
  // 12. Both tiers by era (owner, Dec 30 19:32: defensible after sample size, uncertainty and era differences)
  const tierLines = { under1in20: MAX_DISTANCE, under1in100: out.safeTiers.under1in100.threshold };
  out.tiersByEra = Object.entries(tierLines).map(([name, t]) => ({ tier: name, cap: name === "under1in20" ? 0.05 : 0.01, eras: [...eg.entries()].sort().map(([k, xs]) => { const n = xs.filter((r) => r.d > t).length; return { era: k, games: xs.length, share: r4(n / xs.length), ci: wilson(n, xs.length) }; }).concat([{ era: "2025-26 (all held-out games)", games: cur.length, share: r4(cur.filter((d) => d > t).length / cur.length), ci: wilson(cur.filter((d) => d > t).length, cur.length) }]) }));
  // 5. Named examples (production inputs; Flagg's 2026-27 game is read from the live source)
  const pick: [string, string, number, string][] = [["0022200512", "1629029", 2023, "Doncic 60/21/10"], ["0020500591", "977", 2006, "Bryant 81"], ["0021801161", "201566", 2019, "Westbrook 20/20/21"]];
  const ex: any[] = [];
  for (const [gid, pid, season, label] of pick) { const g = all.find((x) => x.gameId === gid && String(x.nbaId) === pid); if (g) ex.push({ label, season, input: g.input, own: BR[pid]?.[0] ?? null }); }
  try {
    const { getLiveSeason } = await import("@/lib/live/snapshot");
    const { gameInputFor } = await import("@/lib/gameMatch/live");
    const s = await getLiveSeason(2027);
    for (const [gid, pid, label] of [["0022600465", "1642843", "Flagg 39/11/10 (Dec 29, 2026)"], ["0022600460", "1626164", "Booker 32 (Dec 28, 2026)"]]) {
      const l = s.playerLines.find((x: any) => x.gameId === gid && String(x.playerId) === pid); if (!l) continue;
      const gi = gameInputFor(s, l); if ("input" in gi) ex.push({ label, season: 2027, input: gi.input, own: BR[pid]?.[0] ?? null });
    }
  } catch (e) { out.liveError = String(e).slice(0, 200); }
  out.examples = ex.map((e, i) => {
    const c = closest(e.input, e.season, e.own)!;
    const u = rng(500 + i), rs: number[] = [];
    for (let rep = 0; rep < 60; rep++) { const q = closest(resample(e.input, u), e.season, e.own); if (q) rs.push(rarityOf(q.d)); }
    rs.sort((a, b) => a - b);
    const k = ref.filter((r) => r.d >= c.d).length;
    return { label: e.label, beyond: GAME_FEATURES.filter((_, k) => c.beyond[k]).map((f) => `${f}:${c.beyond[GAME_FEATURES.indexOf(f)]}`), raw: c.raw.map(r4), closest: c.who, distance: r4(c.d), matchPercentile: styleResemblance(c.d), belowQualityBound: c.d > MAX_DISTANCE, rarityShare: r4(k / ref.length), rarityCI: wilson(k, ref.length), atLeastAsHard: k, resampledP10: r4(rs[Math.floor(0.1 * (rs.length - 1))]), resampledP90: r4(rs[Math.floor(0.9 * (rs.length - 1))]) };
  });
  // The display percentile is not rarity: their relation over the population
  out.percentileVsRarity = [5, 16, 30, 45, 51].map((p) => { const xs = ref.filter((r) => styleResemblance(r.d) === p); const d = xs.length ? xs.map((r) => r.d).sort((a, b) => a - b)[xs.length >> 1] : null; return { percentile: p, gamesAtThisPercentile: xs.length, rarityShare: d == null ? null : r4(ref.filter((r) => r.d >= d).length / ref.length) }; });
  // Table that production would use (D1 quantiles from 80th to 99.9th of the full reference population)
  const all_ = ref.map((r) => r.d).sort((a, b) => a - b);
  out.table = { n: all_.length, quantiles: [0.8, 0.85, 0.9, 0.95, 0.97, 0.98, 0.99, 0.995, 0.998].map((q) => ({ q, d: r4(all_[Math.floor(q * (all_.length - 1))]) })) };
  fs.writeFileSync("research/game_match_audit/results/rarity.json", JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...out, precision: `${out.precision.length} games` }, null, 1));
}, 3_600_000);
