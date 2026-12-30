import { test } from "vitest";
import fs from "node:fs";
import { candidates, profile, type Variant } from "./engine";
const deep = JSON.parse(fs.readFileSync("research/game_match_audit/out-deep.json", "utf8"));
const V_W: Variant = { key: "era", label: "", gameRef: "era", gameClip: "p99", seasonScale: "winsor99" };
const V_R: Variant = { key: "era_raw", label: "", gameRef: "era", gameClip: "none", seasonScale: "raw" };
const softT = (c: number) => (z: number) => (Math.abs(z) <= c ? z : Math.sign(z) * (c + Math.log(1 + Math.abs(z) - c)));
const softD = (c: number) => (z: number) => (Math.abs(z) <= c ? 1 : 1 / (1 + Math.abs(z) - c));
const M: Record<string, { scale: "w" | "r"; t: (z: number) => number; dt: (z: number) => number }> = {
  clip99: { scale: "w", t: (z) => z, dt: () => 1 }, none: { scale: "r", t: (z) => z, dt: () => 1 },
  "soft-2": { scale: "r", t: softT(2), dt: softD(2) }, "soft-2.5": { scale: "r", t: softT(2.5), dt: softD(2.5) }, "soft-3": { scale: "r", t: softT(3), dt: softD(3) },
};
const load = (s: number) => JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"));
const picks: [number, string, string][] = [[2023, "0022200512", "doncilu01"], [2006, "0020500591", "bryanko01"], [2024, "0022300634", "doncilu01"], [2017, "0021601076", "bookede01"], [2024, "0022300608", "embiijo01"], [2018, "0021700748", "hardeja01"], [2019, "0021801161", "westbru01"], [2011, "0021000125", "loveke01"], [2011, "0021000023", "rondora01"], [2023, "0022200450", "jokicni01"]];
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const pctOf = (qs: number[], d: number) => { const n = 100; if (d <= qs[0]) return 99; if (d >= qs[n]) return 0; let i = 0; while (i < n && qs[i + 1] < d) i++; const sp = qs[i + 1] - qs[i]; const f = (i + (sp > 0 ? (d - qs[i]) / sp : 0)) / n; return Math.max(0, Math.min(99, Math.round(100 * (1 - f)))); };
test("deep examples", () => {
  const C = { w: candidates(V_W), r: candidates(V_R) };
  const out: any = {};
  for (const [key, m] of Object.entries(M)) {
    const fit = deep.methods[key].fit, bound = deep.methods[key].qualityBound;
    const cand = C[m.scale]; const Z = cand.map((c) => c.z.map(m.t));
    const own = new Map<string, number>(); cand.forEach((c, i) => own.set(c.playerId + c.season, i));
    const cal: number[] = [];
    for (const g of load(2026)) { if (!g.tags.full || !g.brId || h(g.brId) % 2) continue; const oi = own.get(g.brId + 2026); if (oi == null) continue; const p = profile(g.input, m.scale === "w" ? V_W : V_R, 2026); if (!p) continue; const z = p.z.map(m.t); cal.push(z.reduce((a, zz, k) => a + (zz - Z[oi][k]) ** 2 / (fit.a[k] * p.sampling[k] * m.dt(p.z[k]) ** 2 + fit.b[k]), 0)); }
    cal.sort((a, b) => a - b); const qs = Array.from({ length: 101 }, (_, i) => cal[Math.min(cal.length - 1, Math.round((i / 100) * (cal.length - 1)))]);
    out[key] = picks.map(([s, gid, br]) => {
      const g = load(s).find((x: any) => x.gameId === gid && x.brId === br);
      const p = profile(g.input, m.scale === "w" ? V_W : V_R, s)!;
      const z = p.z.map(m.t), v = p.z.map((zz, k) => fit.a[k] * p.sampling[k] * m.dt(zz) ** 2 + fit.b[k]);
      const sc = cand.map((c, i) => ({ c, d: c.playerId === br ? Infinity : Z[i].reduce((a, zc, k) => a + (z[k] - zc) ** 2 / v[k], 0) })).sort((a, b) => a.d - b.d);
      const seen = new Set<string>(); const top: string[] = [];
      for (const x of sc) { if (seen.has(x.c.playerId)) continue; seen.add(x.c.playerId); top.push(`${x.c.name} ${x.c.season - 1}-${String(x.c.season).slice(-2)} (${pctOf(qs, x.d)}${x.d > bound ? ", not close" : ""})`); if (top.length === 2) break; }
      const b = g.input.player;
      return `${g.name} ${g.date} ${b.pts}/${b.reb}/${b.ast}: ${top.join(" | ")}`;
    });
  }
  fs.writeFileSync("research/game_match_audit/out-deepex.json", JSON.stringify(out, null, 1));
});
