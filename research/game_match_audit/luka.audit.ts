import { test, expect } from "vitest";
import fs from "node:fs";
import { GAME_FEATURES, candidatesFrom, gameProfile, matchGame, distance, styleResemblance } from "@/lib/gameMatch/model";
import { pool, PRODUCTION, candidates, profile, ranked, contributions, dist, type Variant } from "./engine";
const games = JSON.parse(fs.readFileSync("research/game_match_audit/data/games-2023.json", "utf8"));
const luka = games.find((g: any) => g.gameId === "0022200512" && g.brId === "doncilu01");
test("Luka: production reproduction and term-by-term decomposition", () => {
  // 1. Production code path.
  const prof = gameProfile(luka.input, pool);
  if (!prof.eligible) throw new Error("ineligible");
  const prodC = candidatesFrom(pool);
  const m = matchGame(prof, prodC, { excludePlayerId: "doncilu01", alternatives: "discovery" });
  // 2. Engine, default variant: must match production exactly.
  const g = profile(luka.input, PRODUCTION, 2023)!;
  const r = ranked(g, candidates(PRODUCTION), "doncilu01", 10);
  expect(r.top[0].c.playerId).toBe(m.matches[0].candidate.playerId);
  expect(Math.abs(r.top[0].d - m.matches[0].distance)).toBeLessThan(1e-9);
  const top = r.top[0].c;
  const contrib = contributions(g, top);
  const D = contrib.reduce((a, b) => a + b, 0);
  const st = pool.seasons["2026"];
  const idx = GAME_FEATURES.map((f) => pool.features.indexOf(f));
  const table = GAME_FEATURES.map((f, k) => ({
    feature: f, gameRaw: +g.raw[k].toFixed(4), seasonRaw: top.raw[k], cap2026: [st.lo[idx[k]], st.hi[idx[k]]], gameCapped: g.capped[k], seasonCapped: top.raw[k] > st.hi[idx[k]] || top.raw[k] < st.lo[idx[k]],
    gameZ: +g.z[k].toFixed(3), gameZuncapped: +g.zUncapped[k].toFixed(3), seasonZ: +top.z[k].toFixed(3), sdTotal: +Math.sqrt(g.variance[k]).toFixed(3), weight: +g.weight[k].toFixed(3), contribution: +contrib[k].toFixed(4), share: +(contrib[k] / D).toFixed(4),
    contributionIfUncapped: +(((g.zUncapped[k] - top.z[k]) ** 2) / g.variance[k]).toFixed(3),
  }));
  const out = { production: { top: m.matches.map((x) => [x.candidate.name, x.candidate.season, +x.distance.toFixed(3), styleResemblance(x.distance), x.rank]), D: +D.toFixed(4), resemblance: styleResemblance(D) }, table, top10: r.top.map((x) => [x.c.name, x.c.season, +x.d.toFixed(3), styleResemblance(x.d), x.rank]) };
  // Leave-one-feature-out (does Giannis stay closest?)
  const loo = GAME_FEATURES.map((f, k) => {
    const gg = { ...g, variance: g.variance.map((v, j) => (j === k ? 1e12 : v)) };
    const rr = ranked(gg as any, candidates(PRODUCTION), "doncilu01", 1).top[0];
    return [f, rr.c.name, rr.c.season, +rr.d.toFixed(3)];
  });
  (out as any).leaveOneOut = loo;
  // Same-ceiling sensitivity: Giannis's z if his season were NOT winsorized.
  fs.writeFileSync("research/game_match_audit/out-luka.json", JSON.stringify(out, null, 1));
});
