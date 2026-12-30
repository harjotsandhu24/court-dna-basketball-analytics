/**
 * Rebuilds the Style Match landmarks after the weight change (Dec 30, 2026), with the site's own similarityIndex:
 *  - PAIR_SCORE_PERCENTILES: 1,000,000 seeded random pairs of different players (as before)
 *  - OWN_SEASON_SCORES: the score between a player's consecutive qualified seasons, 10th and 50th percentiles, the
 *    anchor for "Very similar" and "Similar" (research/player_dna_v2/labels_options.py)
 * Writes research/player_dna_v2/results/pair_table.json.
 */
import { test } from "vitest";
import fs from "node:fs";
import { similarityIndex } from "@/lib/similarity";
const rows = JSON.parse(fs.readFileSync("public/data/similarity_pool.json", "utf8")) as { player_id: string; season: number; vector: Record<string, number> }[];
test("pair table", () => {
  let seed = 20261230; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const s: number[] = [];
  while (s.length < 1_000_000) { const i = Math.floor(r() * rows.length), j = Math.floor(r() * rows.length); if (rows[i].player_id !== rows[j].player_id) s.push(similarityIndex(rows[i].vector, rows[j].vector)); }
  s.sort((a, b) => a - b);
  const table = Array.from({ length: 101 }, (_, p) => Math.round(s[Math.floor((p / 100) * (s.length - 1))] * 10) / 10);
  const by = new Map(rows.map((e) => [`${e.player_id}|${e.season}`, e]));
  const own: number[] = [], ownOdd: number[] = [], ownEven: number[] = [];
  for (const e of rows) { const n = by.get(`${e.player_id}|${e.season + 1}`); if (!n) continue; const v = similarityIndex(e.vector, n.vector); own.push(v); (e.season % 2 ? ownOdd : ownEven).push(v); }
  const pct = (xs: number[], p: number) => { const a = [...xs].sort((x, y) => x - y); return Math.round(a[Math.floor((p / 100) * (a.length - 1))] * 10) / 10; };
  // Higher score = more alike, so the 10% most alike consecutive seasons start at the 90th percentile of scores.
  const out = { table, own: { pairs: own.length, top10: pct(own, 90), median: pct(own, 50), top10_odd: pct(ownOdd, 90), median_odd: pct(ownOdd, 50), top10_even: pct(ownEven, 90), median_even: pct(ownEven, 50) } };
  fs.writeFileSync("research/player_dna_v2/results/pair_table.json", JSON.stringify(out, null, 1));
}, 600000);
