import { test } from "vitest";
import fs from "node:fs";
import { GAME_FEATURES } from "@/lib/gameMatch/model";
import { pool, PRODUCTION, candidates, profile, dist, ranked, contributions, quantiles, resemblanceFrom, type Variant, type Cand } from "./engine";
const V: Variant[] = [
  PRODUCTION,
  { key: "era_raw", label: "Era reference, no clipping", gameRef: "era", gameClip: "none", seasonScale: "raw" },
  { key: "era_soft3", label: "Era reference, soft beyond |z| 3", gameRef: "era", gameClip: "none", seasonScale: "raw", soft: 3 },
];
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const all: any[] = [];
for (let s = 1997; s <= 2026; s++) for (const g of JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"))) all.push(g);
const pick = ["0022200512|doncilu01", "0020500591|bryanko01", "0022300634|doncilu01", "0021601076|bookede01", "0022300608|embiijo01", "0022200917|lillada01", "0021700748|hardeja01", "0021801161|westbru01", "0021000125|loveke01", "0021000023|rondora01", "0022200450|jokicni01", "0022400909|jokicni01"];
const lab = (c: Cand) => `${c.name} ${c.season - 1}-${String(c.season).slice(-2)}`;
test("examples", () => {
  const out: any = { variants: {} };
  // ordinary examples: deterministic picks from 2025-26 check-half players
  const ord = all.filter((g) => g.season === 2026 && g.tags.full && g.brId && h(g.brId) % 2 && h(g.gameId + g.nbaId) % 997 === 3).slice(0, 6);
  const ex = [...pick.map((k) => all.find((g) => `${g.gameId}|${g.brId}` === k)), ...ord];
  for (const v of V) {
    const C = candidates(v);
    const own = new Map<string, Cand>(); for (const c of C) own.set(c.playerId + c.season, c);
    const fit: number[] = [], best: number[] = [];
    const cal = all.filter((g) => g.season === 2026 && g.tags.full && g.brId && own.has(g.brId + 2026));
    for (const g of cal) {
      const p = profile(g.input, v, 2026); if (!p) continue;
      if (!(h(g.brId) % 2)) fit.push(dist(p, own.get(g.brId + 2026)!));
      else if (h(g.gameId) % 3 === 0) best.push(ranked(p, C, g.brId, 1).top[0].d);
    }
    const qs = quantiles(fit);
    const sb = [...best].sort((a, b) => a - b);
    const maxD = sb[Math.floor(0.95 * (sb.length - 1))];
    const bar = resemblanceFrom(qs, maxD);
    // near-tie: is the 2nd season within the model's own uncertainty of the 1st?
    const rows = ex.map((g: any) => {
      const p = profile(g.input, v, g.season)!;
      const r = ranked(p, C, g.brId, 3).top;
      const c = contributions(p, r[0].c), D = r[0].d;
      let se = 0; for (let k = 0; k < GAME_FEATURES.length; k++) se += (r[0].c.z[k] - r[1].c.z[k]) ** 2 / p.variance[k];
      const gapSE = (r[1].d - r[0].d) / (2 * Math.sqrt(se));
      const b = g.input.player;
      return { game: `${g.name} ${g.date} ${b.pts}/${b.reb}/${b.ast}`, matches: r.map((x) => [lab(x.c), +x.d.toFixed(2), resemblanceFrom(qs, x.d), x.d > maxD ? "beyond bar" : "ok"]), nearTieZ: +gapSE.toFixed(2), capped: p.capped.map((x, k) => (x ? GAME_FEATURES[k] : null)).filter(Boolean), top3drivers: c.map((x, k) => [GAME_FEATURES[k], +(x / D).toFixed(3), +p.raw[k].toFixed(3), r[0].c.raw[k]]).sort((a: any, b: any) => b[1] - a[1]).slice(0, 3) };
    });
    out.variants[v.key] = { label: v.label, maxDistance: +maxD.toFixed(3), qualityBarPct: bar, rows };
  }
  fs.writeFileSync("research/game_match_audit/out-examples.json", JSON.stringify(out, null, 1));
});
