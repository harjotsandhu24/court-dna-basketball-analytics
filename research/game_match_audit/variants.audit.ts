/**
 * Variant comparison with per-variant percentile recalibration and held-out validation.
 *  - Calibration: own-season distances of 2025-26 games, split BY PLAYER (hash): fit half -> 101 quantiles; check half
 *    -> uniformity of own-season percentiles (a calibrated scale gives ~10% per decile).
 *  - Cross-era calibration: the same own-season check on the 4% random sample of every season 1997-2025 (own season =
 *    the season containing the game, exactly as calibration). Under a distortion-free model each era stays uniform.
 *  - Discrimination (held-out): for games in season S, the rank of the player's own PREVIOUS season (S-1) among all
 *    seasons of other players. Never the season containing the game.
 *  - Outliers: 50/60/70-point games, triple-doubles, 20+ rebound and 15+ assist games: percentile of the closest
 *    season, how many inputs hit the cap, and the largest plain gap hidden from the top match.
 */
import { test } from "vitest";
import fs from "node:fs";
import { GAME_FEATURES } from "@/lib/gameMatch/model";
import { pool, PRODUCTION, candidates, profile, dist, ranked, quantiles, resemblanceFrom, type Variant, type Cand } from "./engine";

const V: Variant[] = [
  PRODUCTION,
  { key: "game_uncapped", label: "Game uncapped, seasons winsorized (inconsistent)", gameRef: "latest", gameClip: "none", seasonScale: "winsor99" },
  { key: "raw", label: "No clipping anywhere", gameRef: "latest", gameClip: "none", seasonScale: "raw" },
  { key: "w995", label: "Winsorize at 0.5/99.5 (game and seasons)", gameRef: "latest", gameClip: "p995", seasonScale: "winsor995" },
  { key: "z4", label: "No winsorizing; z capped at ±4", gameRef: "latest", gameClip: "none", seasonScale: "raw", zcap: 4 },
  { key: "soft", label: "No winsorizing; soft compression beyond |z| 2.5", gameRef: "latest", gameClip: "none", seasonScale: "raw", soft: 2.5 },
  { key: "era", label: "Era reference (game vs its own season), production clipping", gameRef: "era", gameClip: "p99", seasonScale: "winsor99" },
  { key: "era_raw", label: "Era reference, no clipping", gameRef: "era", gameClip: "none", seasonScale: "raw" },
  { key: "era_soft", label: "Era reference, soft compression beyond |z| 2.5", gameRef: "era", gameClip: "none", seasonScale: "raw", soft: 2.5 },
  { key: "era_z4", label: "Era reference, z capped at ±4", gameRef: "era", gameClip: "none", seasonScale: "raw", zcap: 4 },
];

const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
// NBA id -> Basketball-Reference id: the live bridge, else a unique name match in the pool around that season.
const byName = new Map<string, Map<string, number[]>>();
for (const r of pool.rows) {
  const n = norm(r[3] as string);
  const m = byName.get(n) ?? byName.set(n, new Map()).get(n)!;
  (m.get(r[0] as string) ?? m.set(r[0] as string, []).get(r[0] as string)!).push(r[1] as number);
}
function brOf(g: any): string | null {
  if (g.brId) return g.brId;
  const m = byName.get(norm(g.name ?? ""));
  if (!m) return null;
  const ids = [...m.entries()].filter(([, ss]) => ss.some((s) => Math.abs(s - g.season) <= 2)).map(([id]) => id);
  return ids.length === 1 ? ids[0] : null;
}

const all: any[] = [];
for (let s = 1997; s <= 2026; s++) for (const g of JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"))) { g.br = brOf(g); all.push(g); }
const label = (c: Cand) => `${c.name} ${c.season - 1}-${String(c.season).slice(-2)}`;

test("variants", () => {
  const out: any = { variants: {}, notes: { games: all.length } };
  for (const v of V) {
    const C = candidates(v);
    const own = new Map<string, Cand>();
    for (const c of C) own.set(c.playerId + c.season, c);
    // ---- calibration (2025-26, split by player) ----
    const cal = all.filter((g) => g.season === 2026 && g.tags.full && g.br && own.has(g.br + 2026));
    const fit: number[] = [], chk: { d: number; g: any }[] = [];
    for (const g of cal) {
      const p = profile(g.input, v, 2026);
      if (!p) continue;
      const d = dist(p, own.get(g.br + 2026)!);
      if (h(g.br) % 2) chk.push({ d, g });
      else fit.push(d);
    }
    const qs = quantiles(fit);
    const decile = (ds: number[]) => {
      const b = Array(10).fill(0);
      for (const d of ds) b[Math.min(9, Math.floor(resemblanceFrom(qs, d) / 10))]++;
      return b.map((x) => +(x / Math.max(1, ds.length)).toFixed(3));
    };
    const chkDec = decile(chk.map((x) => x.d));
    // ---- cross-era own-season calibration (random sample) ----
    const eras: Record<string, number[]> = {};
    for (const g of all) {
      if (!g.tags.sample || g.season === 2026 || !g.br || !own.has(g.br + g.season)) continue;
      const p = profile(g.input, v, g.season);
      if (!p) continue;
      const era = g.season <= 2004 ? "1997-2004" : g.season <= 2012 ? "2005-2012" : g.season <= 2019 ? "2013-2019" : "2020-2025";
      (eras[era] ??= []).push(resemblanceFrom(qs, dist(p, own.get(g.br + g.season)!)));
    }
    const eraSummary = Object.fromEntries(Object.entries(eras).sort().map(([k, xs]) => [k, { n: xs.length, medianPct: [...xs].sort((a, b) => a - b)[xs.length >> 1], below10: +(xs.filter((x) => x < 10).length / xs.length).toFixed(3) }]));
    // ---- discrimination: own previous season (held-out: check-half players in 2025-26 + every era sample) ----
    const disc = (games: any[]) => {
      const ranks: number[] = [];
      for (const g of games) {
        const tgt = own.get(g.br + (g.season - 1));
        if (!tgt) continue;
        const p = profile(g.input, v, g.season);
        if (!p) continue;
        const dt = dist(p, tgt);
        let r = 1;
        for (const c of C) if (c.playerId !== g.br && dist(p, c) < dt) r++;
        ranks.push(r);
      }
      const s = [...ranks].sort((a, b) => a - b);
      return { n: s.length, medianRank: s[s.length >> 1], top1pct: +(s.filter((x) => x <= 101).length / s.length).toFixed(3), top5pct: +(s.filter((x) => x <= 506).length / s.length).toFixed(3) };
    };
    const discNow = disc(chk.map((x: any) => x.g).filter((g: any, i: number) => i % 3 === 0));
    const discEra = disc(all.filter((g) => g.tags.sample && g.season < 2026 && g.season > 1997 && g.br && h(g.gameId) % 2 === 0));
    // ---- outliers ----
    const cats: Record<string, (b: any) => boolean> = {
      "50+ pts": (b) => b.pts >= 50, "60+ pts": (b) => b.pts >= 60, "70+ pts": (b) => b.pts >= 70,
      "triple-double": (b) => [b.pts, b.reb, b.ast, b.stl, b.blk].filter((x: number) => x >= 10).length >= 3,
      "20+ reb": (b) => b.reb >= 20, "15+ ast": (b) => b.ast >= 15,
    };
    const ord = chk.map((x: any) => x.g).filter((g: any, i: number) => i % 4 === 0);
    const sum = (games: any[]) => {
      const pcts: number[] = [], caps: number[] = [], hidden: number[] = [], beyond: number[] = [];
      for (const g of games) {
        const p = profile(g.input, v, g.season);
        if (!p) continue;
        const r = ranked(p, C, g.br, 1).top[0];
        pcts.push(resemblanceFrom(qs, r.d));
        caps.push(PRODUCTION === v ? p.capped.filter(Boolean).length : profile(g.input, PRODUCTION, g.season)!.capped.filter(Boolean).length);
        // largest plain relative gap among scoring, usage, assists, rebounds (the volume measures caps hide)
        hidden.push(Math.max(...[0, 1, 5, 7].map((k) => Math.abs(p.raw[k] - r.c.raw[k]) / Math.max(p.raw[k], r.c.raw[k]))));
        beyond.push(r.d > 6.025 ? 1 : 0);
      }
      const s = [...pcts].sort((a, b) => a - b);
      return { n: s.length, medianPct: s[s.length >> 1], p90Pct: s[Math.floor(0.9 * (s.length - 1))], share90plus: +(s.filter((x) => x >= 90).length / s.length).toFixed(3), meanCapped: +(caps.reduce((a, b) => a + b, 0) / caps.length).toFixed(2), medianHiddenGap: +[...hidden].sort((a, b) => a - b)[hidden.length >> 1].toFixed(3) };
    };
    const outl: any = { ordinary: sum(ord) };
    for (const [k, f] of Object.entries(cats)) outl[k] = sum(all.filter((g) => g.br && g.tags.outlier && f(g.input.player)));
    // ---- Luka ----
    const L = all.find((g) => g.gameId === "0022200512" && g.br === "doncilu01");
    const lp = profile(L.input, v, 2023)!;
    const lr = ranked(lp, C, "doncilu01", 3).top.map((x) => [label(x.c), +x.d.toFixed(2), resemblanceFrom(qs, x.d)]);
    out.variants[v.key] = { label: v.label, calibrationN: { fit: fit.length, check: chk.length }, checkDeciles: chkDec, eras: eraSummary, discrimination: { current: discNow, acrossEras: discEra }, outliers: outl, luka: lr };
    fs.writeFileSync("research/game_match_audit/out-variants.json", JSON.stringify(out, null, 1));
    console.log("done", v.key);
  }
});
