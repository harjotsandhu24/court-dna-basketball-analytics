/**
 * Data integrity audit, the live source (llimllib/nba_data) for all 30 seasons plus the current one (research only).
 * Per season: duplicate player lines, team points = sum of player points, games flagged incomplete, final games with
 * no box score, null counting stats (and whether any code path would read them as 0), and the NBA-id bridge.
 */
import { test } from "vitest";
import fs from "node:fs";
import { getLiveSeason } from "@/lib/live/snapshot";
import { hasFinalScore, COMPETITIVE } from "@/lib/live/derive";
import bridge from "@/lib/live/data/historical-bridge.json";
const BR = (bridge as unknown as { map: Record<string, [string, string, string]> }).map;
test("live integrity", async () => {
  const out: any = { seasons: {} };
  // bridge: two NBA ids mapped to one Basketball-Reference id, and how ids were matched
  const rev = new Map<string, string[]>(); const methods: Record<string, number> = {};
  for (const [nba, [br, , m]] of Object.entries(BR)) { (rev.get(br) ?? rev.set(br, []).get(br)!).push(nba); methods[m] = (methods[m] ?? 0) + 1; }
  out.bridge = { entries: Object.keys(BR).length, methods, brIdsWithTwoNbaIds: [...rev.entries()].filter(([, v]) => v.length > 1).slice(0, 10) };
  for (let season = 1997; season <= 2027; season++) {
    let s;
    try { s = await getLiveSeason(season); } catch (e) { out.seasons[season] = { error: String(e) }; continue; }
    const comp = s.playerLines.filter((l) => COMPETITIVE.includes(l.type));
    const keys = new Map<string, number>(); for (const l of comp) keys.set(l.gameId + "|" + l.playerId, (keys.get(l.gameId + "|" + l.playerId) ?? 0) + 1);
    const dup = [...keys.values()].filter((v) => v > 1).length;
    const sums = new Map<string, number | null>();
    for (const l of comp) { const k = l.gameId + "|" + l.teamId; const p = sums.get(k); sums.set(k, p === null || l.pts == null ? null : (p ?? 0) + l.pts); }
    let teamMismatch = 0, teamChecked = 0; const mism: string[] = [];
    for (const t of s.teamLines) { const v = sums.get(t.gameId + "|" + t.teamId); if (v == null || t.pts == null) continue; teamChecked++; if (v !== t.pts) { teamMismatch++; if (mism.length < 3) mism.push(`${t.gameId} ${t.teamId}: team ${t.pts} vs players ${v}`); } }
    const finals = s.games.filter((g) => hasFinalScore(g) && COMPETITIVE.includes(g.type));
    const withLines = new Set(comp.map((l) => l.gameId));
    const noBox = finals.filter((g) => !withLines.has(g.id)).length;
    const nulls: Record<string, number> = {};
    for (const l of comp) for (const k of ["min", "pts", "fgm", "fga", "fta", "ftm", "reb", "ast", "tov", "stl", "blk", "pf"] as const) if ((l as any)[k] == null) nulls[k] = (nulls[k] ?? 0) + 1;
    const played = comp.filter((l) => (l.min ?? 0) > 0);
    const unbridged = new Set(played.filter((l) => !BR[l.playerId]).map((l) => l.playerId)).size;
    out.seasons[season] = { games: finals.length, playerLines: comp.length, duplicateLines: dup, teamTotalsChecked: teamChecked, teamTotalMismatches: teamMismatch, mismatchExamples: mism, incompleteGames: s.incompleteGames.size, finalGamesWithoutBox: noBox, nullCountingStats: nulls, playersWithoutBridge: unbridged };
    fs.writeFileSync("research/full_audit/results/integrity_live.json", JSON.stringify(out, null, 1));
  }
});
