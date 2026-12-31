/** Production gsr-8 (lib/gameMatch/model.ts) must reproduce the calibration harness exactly: same z, same variance, same distances. */
import { test, expect } from "vitest";
import fs from "node:fs";
import { candidatesFrom, gameProfile, distance, type Pool } from "@/lib/gameMatch/model";
import poolJson from "@/lib/gameMatch/pool.json";
import { candidates, profile, type Variant } from "./engine";
const fit = JSON.parse(fs.readFileSync("research/game_match_audit/results/gsr8.json", "utf8")).fit;
const t = (z: number) => (Math.abs(z) <= 2.5 ? z : Math.sign(z) * (2.5 + Math.log(1 + Math.abs(z) - 2.5)));
const dt = (z: number) => (Math.abs(z) <= 2.5 ? 1 : 1 / (1 + Math.abs(z) - 2.5));
const V: Variant = { key: "era_raw", label: "", gameRef: "era", gameClip: "none", seasonScale: "raw" };
test("gsr-8 production equals the harness", () => {
  const pool = poolJson as unknown as Pool;
  const C = candidatesFrom(pool), H = candidates(V);
  expect(C.length).toBe(H.length);
  let worstZ = 0;
  C.forEach((c, i) => c.z.forEach((z, k) => (worstZ = Math.max(worstZ, Math.abs(z - t(H[i].z[k]))))));
  let worstD = 0, n = 0;
  for (const s of [1997, 2003, 2011, 2019, 2026]) {
    const games = JSON.parse(fs.readFileSync(`research/game_match_audit/data/games-${s}.json`, "utf8")).slice(0, 40);
    for (const g of games) {
      const p = gameProfile(g.input, pool, undefined, s), q = profile(g.input, V, s);
      if (!p.eligible || !q) { expect(p.eligible).toBe(!!q); continue; }
      const z = q.z.map(t), v = q.z.map((zz, k) => fit.a[k] * q.sampling[k] * dt(zz) ** 2 + fit.b[k]);
      for (let i = 0; i < C.length; i += 37) {
        let d = 0; for (let k = 0; k < 10; k++) d += (z[k] - t(H[i].z[k])) ** 2 / v[k];
        worstD = Math.max(worstD, Math.abs(d - distance(p, C[i])) / d); n++;
      }
    }
  }
  console.log({ worstZ, worstD, n });
  expect(worstZ).toBeLessThan(1e-9);
  expect(worstD).toBeLessThan(1e-9);
});
