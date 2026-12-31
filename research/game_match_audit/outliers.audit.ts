import { test } from "vitest";
import fs from "node:fs";
import { GAME_FEATURES } from "@/lib/gameMatch/model";
import { pool, PRODUCTION, candidates, profile, dist, ranked, quantiles, resemblanceFrom, type Variant, type Cand } from "./engine";
const V: Variant[] = [
  PRODUCTION,
  { key: "raw", label: "No clipping", gameRef: "latest", gameClip: "none", seasonScale: "raw" },
  { key: "era", label: "Era reference, production clipping", gameRef: "era", gameClip: "p99", seasonScale: "winsor99" },
  { key: "era_raw", label: "Era reference, no clipping", gameRef: "era", gameClip: "none", seasonScale: "raw" },
  { key: "era_soft3", label: "Era reference, soft beyond |z| 3", gameRef: "era", gameClip: "none", seasonScale: "raw", soft: 3 },
  { key: "era_soft", label: "Era reference, soft beyond |z| 2.5", gameRef: "era", gameClip: "none", seasonScale: "raw", soft: 2.5 },
  { key: "era_z4", label: "Era reference, z capped at ±4", gameRef: "era", gameClip: "none", seasonScale: "raw", zcap: 4 },
];
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const byName = new Map<string, Map<string, number[]>>();
for (const r of pool.rows) { const n = norm(r[3] as string); const m = byName.get(n) ?? byName.set(n, new Map()).get(n)!; (m.get(r[0] as string) ?? m.set(r[0] as string, []).get(r[0] as string)!).push(r[1] as number); }
const brOf = (g: any) => { if (g.brId) return g.brId; const m = byName.get(norm(g.name ?? "")); if (!m) return null; const ids = [...m.entries()].filter(([, ss]) => ss.some((s) => Math.abs(s - g.season) <= 2)).map(([id]) => id); return ids.length === 1 ? ids[0] : null; };
const all: any[] = [];
for (let s = 1997; s <= 2026; s++) for (const g of JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"))) { g.br = brOf(g); all.push(g); }
const cats: Record<string, (b: any) => boolean> = {
  "50+ pts": (b) => b.pts >= 50, "60+ pts": (b) => b.pts >= 60,
  "triple-double": (b) => [b.pts, b.reb, b.ast, b.stl, b.blk].filter((x: number) => x >= 10).length >= 3,
  "20+ reb": (b) => b.reb >= 20, "15+ ast": (b) => b.ast >= 15,
};
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };
test("outliers", () => {
  const out: any = {};
  // Cap frequency (production) on ordinary 2025-26 games, by feature and side.
  const capF: Record<string, { hi: number; lo: number }> = {};
  let n = 0;
  for (const g of all.filter((g) => g.season === 2026 && g.tags.full)) {
    const p = profile(g.input, PRODUCTION, 2026); if (!p) continue; n++;
    const st = pool.seasons["2026"];
    GAME_FEATURES.forEach((f, k) => { if (!p.capped[k]) return; const j = pool.features.indexOf(f); (capF[f] ??= { hi: 0, lo: 0 })[p.raw[k] > st.hi[j] ? "hi" : "lo"]++; });
  }
  out.capFrequency2026 = { games: n, byFeature: Object.fromEntries(Object.entries(capF).map(([f, c]) => [f, { high: +(c.hi / n).toFixed(3), low: +(c.lo / n).toFixed(3) }])) };
  for (const v of V) {
    const C = candidates(v);
    const own = new Map<string, Cand>(); for (const c of C) own.set(c.playerId + c.season, c);
    const fit: number[] = [];
    for (const g of all) if (g.season === 2026 && g.tags.full && g.br && own.has(g.br + 2026) && !(h(g.br) % 2)) { const p = profile(g.input, v, 2026); if (p) fit.push(dist(p, own.get(g.br + 2026)!)); }
    const qs = quantiles(fit);
    const res: any = {};
    for (const [k, f] of Object.entries(cats)) {
      const games = all.filter((g) => g.tags.outlier && g.br && f(g.input.player));
      const ownPct: number[] = [], ranks: number[] = [];
      for (const g of games) {
        const p = profile(g.input, v, g.season); if (!p) continue;
        const o = own.get(g.br + g.season); if (o) ownPct.push(resemblanceFrom(qs, dist(p, o)));
        const prev = own.get(g.br + (g.season - 1));
        if (prev) { const dt = dist(p, prev); let r = 1; for (const c of C) if (c.playerId !== g.br && dist(p, c) < dt) r++; ranks.push(r); }
      }
      res[k] = { ownSeasonPctMedian: med(ownPct), ownSeasonPctN: ownPct.length, prevSeasonRank: { n: ranks.length, median: med(ranks), top1pct: +(ranks.filter((x) => x <= 101).length / ranks.length).toFixed(3), top5pct: +(ranks.filter((x) => x <= 506).length / ranks.length).toFixed(3) } };
    }
    out[v.key] = res;
    fs.writeFileSync("research/game_match_audit/out-outliers.json", JSON.stringify(out, null, 1));
  }
});
