/** Extracts verified box-score inputs from the live source (llimllib/nba_data) for the Game DNA audit. Read-only. */
import { test } from "vitest";
import fs from "node:fs";
import { getLiveSeason } from "@/lib/live/snapshot";
import { gameInputFor } from "@/lib/gameMatch/live";
import bridge from "@/lib/live/data/historical-bridge.json";
const BR = (bridge as unknown as { map: Record<string, [string, string, string]> }).map;
const FROM = Number(process.env.FROM ?? 1997), TO = Number(process.env.TO ?? 2026);
// Deterministic pseudo-random sample.
const h = (s: string) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return (x >>> 0) / 2 ** 32; };
test("extract", async () => {
  for (let season = FROM; season <= TO; season++) {
    const out: unknown[] = [];
    let s;
    try { s = await getLiveSeason(season); } catch (e) { fs.writeFileSync(`research/game_match_audit/data/err-${season}.txt`, String(e)); continue; }
    let eligibleish = 0;
    for (const l of s.playerLines) {
      if (l.type !== "regular" && l.type !== "playoff" && (l.type as string) !== "playoffs") { /* keep regular + playoffs only */ if (!/reg|play/i.test(String(l.type))) continue; }
      if (!(Number(l.min) >= 20) || !(Number(l.fga) >= 8)) continue;
      eligibleish++;
      const pts = l.pts ?? 0, reb = l.reb ?? 0, ast = l.ast ?? 0, stl = l.stl ?? 0, blk = l.blk ?? 0;
      const dd = [pts, reb, ast, stl, blk].filter((v) => v >= 10).length;
      const outlier = pts >= 45 || dd >= 3 || reb >= 20 || ast >= 15;
      const full = season === 2026;
      const sample = h(l.gameId + l.playerId) < 0.04;
      if (!outlier && !full && !sample) continue;
      const g = gameInputFor(s, l);
      if ("reason" in g) continue;
      out.push({ season, gameId: l.gameId, date: l.date, type: l.type, nbaId: l.playerId, brId: BR[l.playerId]?.[0] ?? null, name: s.players.get(l.playerId)?.name ?? null, tags: { outlier, sample, full }, input: g.input });
    }
    fs.writeFileSync(`research/game_match_audit/data/games-${season}.json`, JSON.stringify(out));
    console.log(season, eligibleish, out.length);
  }
});
