import { test } from "vitest";
import fs from "node:fs";
import { GAME_FEATURES } from "@/lib/gameMatch/model";
import { candidates, profile, dist, ranked, quantiles, resemblanceFrom, type Variant, type Cand } from "./engine";
import { explainMatch } from "./explain";
const ERA_RAW: Variant = { key: "era_raw", label: "Era reference, no clipping", gameRef: "era", gameClip: "none", seasonScale: "raw" };
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return x >>> 0; };
const load = (s: number) => JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8"));
const picks: [number, string, string, string][] = [[2023, "0022200512", "doncilu01", "Dallas vs New York · Dec 27, 2022"], [2006, "0020500591", "bryanko01", "LA Lakers vs Toronto · Jan 22, 2006"], [2026, "", "", ""]];
test("preview data", () => {
  const C = candidates(ERA_RAW);
  const own = new Map<string, Cand>(); for (const c of C) own.set(c.playerId + c.season, c);
  const g26 = load(2026);
  const fit: number[] = [], best: number[] = [];
  for (const g of g26) if (g.tags.full && g.brId && own.has(g.brId + 2026)) { const p = profile(g.input, ERA_RAW, 2026); if (!p) continue; if (!(h(g.brId) % 2)) fit.push(dist(p, own.get(g.brId + 2026)!)); else if (h(g.gameId) % 3 === 0) best.push(ranked(p, C, g.brId, 1).top[0].d); }
  const qs = quantiles(fit), sb = [...best].sort((a, b) => a - b), maxD = sb[Math.floor(0.95 * (sb.length - 1))];
  const maxRaw = GAME_FEATURES.map((_, k) => Math.max(...C.map((c) => c.raw[k]))), minRaw = GAME_FEATURES.map((_, k) => Math.min(...C.map((c) => c.raw[k])));
  const sen = g26.find((g: any) => g.name?.startsWith("Alperen") && g.date === "2026-01-01");
  const games = [
    { g: load(2023).find((x: any) => x.gameId === "0022200512" && x.brId === "doncilu01"), ctx: "Dallas vs New York · Dec 27, 2022", short: "Dončić" },
    { g: load(2006).find((x: any) => x.gameId === "0020500591" && x.brId === "bryanko01"), ctx: "LA Lakers vs Toronto · Jan 22, 2006", short: "Bryant" },
    { g: sen, ctx: "Houston · Jan 1, 2026", short: "Şengün" },
  ];
  const out = games.map(({ g, ctx, short }) => {
    const p = profile(g.input, ERA_RAW, g.season)!;
    const r = ranked(p, C, g.brId, 4).top;
    const b = g.input.player;
    return {
      player: g.name, ctx, line: `${b.pts} PTS · ${b.reb} REB · ${b.ast} AST`, ref: `${p.refSeason - 1}-${String(p.refSeason).slice(-2)}`,
      matches: r.slice(0, 3).map((m, i) => {
        const pct = resemblanceFrom(qs, m.d);
        const nx = r[i + 1];
        let se = 0; for (let k = 0; k < GAME_FEATURES.length; k++) se += (m.c.z[k] - nx.c.z[k]) ** 2 / p.variance[k];
        const tieZ = Math.abs(nx.d - m.d) / (2 * Math.sqrt(se));
        const e = explainMatch(p, m.c, maxRaw, minRaw, tieZ <= 0.5 ? { c: nx.c, d: nx.d, pct: resemblanceFrom(qs, nx.d) } : null, m.d, { game: short, season: m.c.name.split(" ").slice(-1)[0] });
        return { name: m.c.name, id: m.c.playerId, season: `${m.c.season - 1}-${String(m.c.season).slice(-2)}`, team: m.c.team, pct, rank: m.rank, close: m.d <= maxD, d: +m.d.toFixed(2), ...e };
      }),
    };
  });
  fs.writeFileSync("research/game_match_audit/out-preview.json", JSON.stringify({ pool: C.length, maxD, out }, null, 1));
});
