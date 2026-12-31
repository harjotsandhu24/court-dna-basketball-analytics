/**
 * DNA Daily featured-performance selection: production (rules A and B, Game Score) vs balanced alternatives, over every
 * date of six complete seasons (research only). Alternatives keep A and B unchanged, so every night production would
 * feature an exceptional Game Score is still featured, and ADD rare non-scoring lines:
 *   D   rebounds, assists or stocks (steals + blocks) reached by at most RARE of the season's player games so far
 *   E   efficient scoring: points over par (points minus the season-so-far league points per shooting attempt x his
 *       shooting attempts) reached by at most RARE
 * Cards: at most 3 per night, one per player, ranked by rarity (share of games at or above the line's value; for A the
 * Game Score share), then Game Score. Run: SEASONS=... npx vitest run --config research/game_match_audit/vitest.config.ts research/daily_selection/compare.audit.ts
 */
import { test } from "vitest";
import fs from "node:fs";
import { getLiveSeason } from "@/lib/live/snapshot";
import { featuredPerformances, standoutPerformancesOn, gameScore, scheduleDates, COMPETITIVE, hasFinalScore, FEATURED_RULE } from "@/lib/live/derive";
import bridge from "@/lib/live/data/historical-bridge.json";
const BR = (bridge as unknown as { map: Record<string, [string, string, string]> }).map;
const SEASONS = (process.env.SEASONS ?? "2004,2010,2016,2020,2024,2026").split(",").map(Number);
type L = any;
const stocks = (l: L) => (l.stl ?? 0) + (l.blk ?? 0);
const tsa = (l: L) => l.fga + 0.44 * l.fta;
const td = (l: L) => [l.pts, l.reb, l.ast, l.stl, l.blk].filter((v: number) => v >= 10).length >= 3;
const VARIANTS: Record<string, { rare: number; eff: boolean; keepProduction: boolean } | null> = {
  production: null,
  "balanced D 0.1% (rarity order)": { rare: 0.001, eff: false, keepProduction: false },
  "balanced D+E 0.1% (rarity order)": { rare: 0.001, eff: true, keepProduction: false },
  "balanced D+E 0.1% (production first)": { rare: 0.001, eff: true, keepProduction: true },
  "balanced D+E 0.05% (production first)": { rare: 0.0005, eff: true, keepProduction: true },
};

test("daily selection comparison", async () => {
  const out: any = { seasons: {}, totals: {} };
  for (const season of SEASONS) {
    const s = await getLiveSeason(season);
    const meta = JSON.parse(fs.readFileSync(`public/data/seasons/${season}.json`, "utf8")) as any[];
    const posById = new Map(meta.map((r) => [r.player_id, r.pos_group]));
    const posOf = (pid: string) => posById.get(BR[pid]?.[0]) ?? "unknown";
    const final = new Set(s.games.filter((g) => hasFinalScore(g) && COMPETITIVE.includes(g.type)).map((g) => g.id));
    const all = s.playerLines.filter((l) => final.has(l.gameId) && (l.min ?? 0) > 0 && gameScore(l) != null).sort((a, b) => a.date.localeCompare(b.date));
    const res: Record<string, { cards: L[]; nights: number; fallback: number }> = {};
    for (const k of Object.keys(VARIANTS)) res[k] = { cards: [], nights: 0, fallback: 0 };
    let ptr = 0; const pool: L[] = [];
    const dupWithStandouts: Record<string, number> = {}; Object.keys(VARIANTS).forEach((k) => (dupWithStandouts[k] = 0));
    for (const date of scheduleDates(s)) {
      while (ptr < all.length && all[ptr].date <= date) pool.push(all[ptr++]);
      const tonight = pool.filter((l) => l.date === date);
      if (!tonight.length) continue;
      const prod = featuredPerformances(s, date);
      const st = standoutPerformancesOn(s, date, 5);
      const stKeys = new Set(st.map((x) => x.line.gameId + x.line.playerId));
      res.production.nights++; if (prod[0]?.kind === "fallback") res.production.fallback++;
      for (const f of prod) { res.production.cards.push({ l: f.performance.line, reason: f.kind }); if (stKeys.has(f.performance.line.gameId + f.performance.line.playerId)) dupWithStandouts.production++; }
      // shared ingredients for the alternatives
      const n = pool.length;
      const sorted = (f: (l: L) => number) => pool.map(f).sort((a, b) => a - b);
      const atLeast = (arr: number[], x: number) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return arr.length - lo; };
      const G = sorted((l) => gameScore(l)!), R = sorted((l) => l.reb ?? 0), A = sorted((l) => l.ast ?? 0), S = sorted(stocks);
      const ppa = pool.reduce((a, l) => a + l.pts, 0) / Math.max(1, pool.reduce((a, l) => a + tsa(l), 0));
      const par = (l: L) => l.pts - ppa * tsa(l);
      const P = sorted(par);
      const prodKinds = new Map(prod.filter((f) => f.kind !== "fallback").map((f) => [f.performance.line.gameId + f.performance.line.playerId, f.kind]));
      for (const [k, v] of Object.entries(VARIANTS)) {
        if (!v) continue;
        res[k].nights++;
        if (n < FEATURED_RULE.minPool) { res[k].fallback++; res[k].cards.push({ l: prod[0]?.performance.line, reason: "fallback" }); continue; }
        const rows: { l: L; reason: string; share: number; gs: number }[] = [];
        for (const l of tonight) {
          const gs = gameScore(l)!;
          const opts: { reason: string; share: number }[] = [];
          const pk = prodKinds.get(l.gameId + l.playerId);
          if (pk) opts.push({ reason: pk === "exceptional" ? "A game score" : "B rare line", share: atLeast(G, gs) / n });
          const cat: [string, number[], number][] = [["D rebounds", R, l.reb ?? 0], ["D assists", A, l.ast ?? 0], ["D stocks", S, stocks(l)]];
          if (v.eff) cat.push(["E efficient scoring", P, par(l)]);
          for (const [r, arr, x] of cat) { const sh = atLeast(arr, x) / n; if (sh <= v.rare) opts.push({ reason: r, share: sh }); }
          if (opts.length) { const best = v.keepProduction && pk ? opts[0] : opts.sort((a, b) => a.share - b.share)[0]; rows.push({ l, gs, ...best }); }
        }
        // "production first": every card production picks keeps its slot (same order); rare non-scoring lines fill the rest.
        const rank = (r: (typeof rows)[number]) => (v.keepProduction && r.reason.startsWith("A") ? -2 : v.keepProduction && r.reason.startsWith("B") ? -1 : 0);
        rows.sort((a, b) => rank(a) - rank(b) || (v.keepProduction && rank(a) < 0 ? b.gs - a.gs : a.share - b.share || b.gs - a.gs));
        const seen = new Set<string>(); const pick: typeof rows = [];
        for (const r of rows) { if (seen.has(r.l.playerId)) continue; seen.add(r.l.playerId); pick.push(r); if (pick.length === FEATURED_RULE.maxCards) break; }
        if (!pick.length) { res[k].fallback++; res[k].cards.push({ l: prod[0]?.performance.line, reason: "fallback" }); continue; }
        for (const r of pick) { res[k].cards.push({ l: r.l, reason: r.reason }); if (stKeys.has(r.l.gameId + r.l.playerId)) dupWithStandouts[k]++; }
      }
    }
    // metrics
    const minutesShare: Record<string, number> = {}; let mt = 0;
    for (const l of all) { const p = posOf(l.playerId); minutesShare[p] = (minutesShare[p] ?? 0) + l.min; mt += l.min; }
    for (const k in minutesShare) minutesShare[k] = +(minutesShare[k] / mt).toFixed(3);
    const cats: Record<string, (l: L) => boolean> = { "40+ points": (l) => l.pts >= 40, "50+ points": (l) => l.pts >= 50, "triple-double": td, "20+ rebounds": (l) => l.reb >= 20, "15+ assists": (l) => l.ast >= 15, "5+ steals": (l) => l.stl >= 5, "5+ blocks": (l) => l.blk >= 5, "8+ stocks": (l) => stocks(l) >= 8, "30 pts on 75%+ TS": (l) => l.pts >= 30 && l.pts / (2 * tsa(l)) >= 0.75 };
    const per: any = { minutesShareByPosition: minutesShare };
    for (const [k, r] of Object.entries(res)) {
      const q = r.cards.filter((c) => c.reason !== "fallback" && c.l);
      const keys = new Set(q.map((c) => c.l.gameId + c.l.playerId));
      const pos: Record<string, number> = {}; for (const c of q) { const p = posOf(c.l.playerId); pos[p] = (pos[p] ?? 0) + 1; } for (const p in pos) pos[p] = +(pos[p] / q.length).toFixed(3);
      const reasons: Record<string, number> = {}; for (const c of q) reasons[c.reason] = (reasons[c.reason] ?? 0) + 1;
      per[k] = { nights: r.nights, fallbackNights: r.fallback, qualifiedCards: q.length, cardsPerNight: +(q.length / r.nights).toFixed(2), reasons, byPosition: pos, duplicatesWithStandoutsTop5: dupWithStandouts[k],
        featuredRate: Object.fromEntries(Object.entries(cats).map(([c, f]) => { const g = all.filter(f); return [c, { games: g.length, featured: +(g.filter((l) => keys.has(l.gameId + l.playerId)).length / Math.max(1, g.length)).toFixed(3) }]; })) };
    }
    out.seasons[season] = per;
    fs.writeFileSync("research/daily_selection/results/compare.json", JSON.stringify(out, null, 1));
  }
}, 7_200_000);
