import { test } from "vitest";
import fs from "node:fs";
import { GAME_FEATURES } from "@/lib/gameMatch/model";
import { PRODUCTION, candidates, profile, dist, ranked, contributions, quantiles, resemblanceFrom, type Variant, type Cand } from "./engine";
const ERA_RAW: Variant = { key: "era_raw", label: "Era reference, no clipping", gameRef: "era", gameClip: "none", seasonScale: "raw" };
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const g26 = JSON.parse(fs.readFileSync("research/game_match_audit/data/games-2026.json", "utf8"));
const g23 = JSON.parse(fs.readFileSync("research/game_match_audit/data/games-2023.json", "utf8"));
const L = g23.find((g: any) => g.gameId === "0022200512" && g.brId === "doncilu01");
test("design data", () => {
  const out: any = {};
  for (const v of [PRODUCTION, ERA_RAW]) {
    const C = candidates(v);
    const own = new Map<string, Cand>(); for (const c of C) own.set(c.playerId + c.season, c);
    const fit: number[] = [];
    for (const g of g26) if (g.tags.full && g.brId && own.has(g.brId + 2026) && !(h(g.brId) % 2)) { const p = profile(g.input, v, 2026); if (p) fit.push(dist(p, own.get(g.brId + 2026)!)); }
    const qs = quantiles(fit);
    const p = profile(L.input, v, 2023)!;
    const r = ranked(p, C, "doncilu01", 3).top;
    // historical range of each metric across all seasons in the pool (for "beyond any season" notes)
    const maxRaw = GAME_FEATURES.map((_, k) => Math.max(...C.map((c) => c.raw[k])));
    out[v.key] = {
      refSeason: p.refSeason,
      matches: r.map((m) => {
        const c = contributions(p, m.c);
        return { name: m.c.name, season: m.c.season, team: m.c.team, d: +m.d.toFixed(3), pct: resemblanceFrom(qs, m.d), rank: m.rank,
          rows: GAME_FEATURES.map((f, k) => ({ f, game: +p.raw[k].toFixed(4), season: m.c.raw[k], zg: +p.z[k].toFixed(2), zs: +m.c.z[k].toFixed(2), sd: +Math.sqrt(p.variance[k]).toFixed(2), share: +(c[k] / m.d).toFixed(3), capped: p.capped[k], beyondHistory: p.raw[k] > maxRaw[k] })) };
      }),
    };
  }
  fs.writeFileSync("research/game_match_audit/out-design.json", JSON.stringify(out, null, 1));
});
