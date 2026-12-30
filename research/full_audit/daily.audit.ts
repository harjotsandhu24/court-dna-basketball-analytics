/**
 * DNA Daily featured performances and Standouts audit (research only): runs the shipped selection functions over every
 * date of several complete seasons and checks fairness by position and role, the balance of scoring vs other skills,
 * defensive / low-minute games, and recomputes every published count independently.
 * Run: npx vitest run --config research/game_match_audit/vitest.config.ts research/full_audit/daily.audit.ts
 */
import { test } from "vitest";
import fs from "node:fs";
import { getLiveSeason } from "@/lib/live/snapshot";
import { featuredPerformances, standoutPerformancesOn, gameScore, scheduleDates, COMPETITIVE, hasFinalScore, FEATURED_RULE, STANDOUT_THRESHOLD, STANDOUT_CATEGORIES } from "@/lib/live/derive";
import bridge from "@/lib/live/data/historical-bridge.json";

const BR = (bridge as unknown as { map: Record<string, [string, string, string]> }).map;
const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");
const SEASONS = (process.env.SEASONS ?? "2004,2010,2016,2020,2024,2026").split(",").map(Number);

test("daily audit", async () => {
  const out: any = { seasons: {} };
  for (const season of SEASONS) {
    const s = await getLiveSeason(season);
    // positions from the season file (Guard/Wing/Big), by bridge id or unique name
    const meta = JSON.parse(fs.readFileSync(`public/data/seasons/${season}.json`, "utf8")) as any[];
    const byId = new Map(meta.map((r) => [r.player_id, r.pos_group]));
    const byName = new Map<string, string | null>();
    for (const r of meta) { const n = norm(r.player); byName.set(n, byName.has(n) ? null : r.pos_group); }
    const posOf = (pid: string) => byId.get(BR[pid]?.[0]) ?? byName.get(norm(s.players.get(pid)?.name ?? "")) ?? "unknown";
    const lines = s.playerLines.filter((l) => COMPETITIVE.includes(l.type) && (l.min ?? 0) > 0);
    const gamesFinal = new Set(s.games.filter(hasFinalScore).map((g) => g.id));
    const pool = lines.filter((l) => gamesFinal.has(l.gameId));
    // Game Score makeup over all player games
    const gs = pool.map((l) => ({ l, g: gameScore(l) })).filter((x) => x.g != null) as { l: any; g: number }[];
    const scoringPart = (l: any) => l.pts + 0.4 * l.fgm - 0.7 * l.fga - 0.4 * (l.fta - l.ftm);
    const corr = (a: number[], b: number[]) => { const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < a.length; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; } return sab / Math.sqrt(saa * sbb); };
    const r_pts = corr(gs.map((x) => x.g), gs.map((x) => x.l.pts));
    const sortedG = gs.map((x) => x.g).sort((a, b) => a - b);
    const p995 = sortedG[Math.floor(0.995 * (sortedG.length - 1))], p975 = sortedG[Math.floor(0.975 * (sortedG.length - 1))];
    // Run the shipped selection for every date.
    const featured: any[] = [], standouts: any[] = [];
    let countMismatch = 0, countChecked = 0, pctMismatch = 0;
    for (const date of scheduleDates(s)) {
      const f = featuredPerformances(s, date);
      for (const x of f) featured.push({ date, kind: x.kind, l: x.performance.line, gs: x.gameScore, pct: x.percentile, higher: x.higher, pool: x.pool });
      const st = standoutPerformancesOn(s, date, 5, f.map((x) => ({ gameId: x.performance.line.gameId, playerId: x.performance.line.playerId })));
      for (const x of st) {
        standouts.push({ date, l: x.line, reached: x.reached, matching: x.matching, pool: x.pool });
        // independent recount of the published "N of M player games this season reached ..."
        const dpool = pool.filter((l) => l.date <= date);
        const m = dpool.filter((l) => x.reached.every((r) => ((l as any)[r.key] ?? -1) >= r.value)).length;
        countChecked++; if (m !== x.matching || dpool.length !== x.pool) countMismatch++;
      }
      // independent recount of a featured card's "higher" (games through the date with a strictly higher Game Score)
      for (const x of f) {
        const dg = pool.filter((l) => l.date <= date).map(gameScore).filter((v) => v != null) as number[];
        if (dg.filter((v) => v > x.gameScore).length !== x.higher || dg.length !== x.pool) pctMismatch++;
      }
    }
    const fe = featured.filter((x) => x.kind !== "fallback");
    const share = <T,>(xs: T[], p: (x: T) => boolean) => +(xs.filter(p).length / Math.max(1, xs.length)).toFixed(3);
    const posShare = (xs: any[], w: (x: any) => number = () => 1) => { const o: Record<string, number> = {}; let t = 0; for (const x of xs) { const p = posOf(x.l?.playerId ?? x.playerId); o[p] = (o[p] ?? 0) + w(x); t += w(x); } for (const k in o) o[k] = +(o[k] / t).toFixed(3); return o; };
    const td = (l: any) => [l.pts, l.reb, l.ast, l.stl, l.blk].filter((v: number) => v >= 10).length >= 3;
    const featKeys = new Set(featured.map((x) => x.l.gameId + x.l.playerId));
    const cats: Record<string, (l: any) => boolean> = {
      "40+ points": (l) => l.pts >= 40, "triple-double": td, "20+ rebounds": (l) => l.reb >= 20, "15+ assists": (l) => l.ast >= 15,
      "5+ blocks": (l) => l.blk >= 5, "5+ steals": (l) => l.stl >= 5, "4+ steals and 4+ blocks": (l) => l.stl >= 4 && l.blk >= 4,
    };
    const catRates = Object.fromEntries(Object.entries(cats).map(([k, f]) => { const g = pool.filter(f); return [k, { games: g.length, featured: share(g, (l) => featKeys.has(l.gameId + l.playerId)) }]; }));
    // low-minute exceptional: under 24 minutes and Game Score per 36 in the season's top 0.5% (among 10+ minute games)
    const per36 = gs.filter((x) => x.l.min >= 10).map((x) => ({ ...x, p: (x.g * 36) / x.l.min }));
    const p36 = per36.map((x) => x.p).sort((a, b) => a - b)[Math.floor(0.995 * (per36.length - 1))];
    const lowMin = per36.filter((x) => x.l.min < 24 && x.p >= p36);
    // rare stat lines (rule-B rarity) that failed the Game Score gate, by what made them rare
    const rareFail: Record<string, { rare: number; failedGate: number }> = {};
    for (const st of standouts) {
      if (st.matching / st.pool > FEATURED_RULE.rareShare) continue;
      const lead = st.reached.some((r: any) => r.key === "stl" || r.key === "blk") ? "includes steals/blocks" : st.reached.length >= 3 ? "triple-double type" : st.reached.some((r: any) => r.key === "pts") && st.reached.length === 1 ? "points only" : "other";
      const x = (rareFail[lead] ??= { rare: 0, failedGate: 0 }); x.rare++;
      const g = gameScore(st.l)!; if (g < p975) x.failedGate++;
    }
    out.seasons[season] = {
      playerGames: pool.length, dates: scheduleDates(s).length,
      gameScore: { corr_with_points: +r_pts.toFixed(3), r2_points: +(r_pts ** 2).toFixed(3), scoring_share_of_top_half_pct_games: +(gs.filter((x) => x.g >= p995).reduce((a, x) => a + scoringPart(x.l) / x.g, 0) / gs.filter((x) => x.g >= p995).length).toFixed(3) },
      featured: { cards: featured.length, qualified: fe.length, fallback: featured.length - fe.length, ruleB: share(featured, (x) => x.kind === "rare"),
        pts30plus: share(fe, (x) => x.l.pts >= 30), tripleDouble: share(fe, (x) => td(x.l)), medianPts: fe.map((x) => x.l.pts).sort((a, b) => a - b)[fe.length >> 1],
        byPosition: posShare(fe), minutesShareByPosition: posShare(pool.map((l) => ({ l })), (x) => x.l.min ?? 0), top975GameScoreByPosition: posShare(gs.filter((x) => x.g >= p975)) },
      categories: catRates,
      lowMinuteExceptional: { games: lowMin.length, featured: share(lowMin, (x) => featKeys.has(x.l.gameId + x.l.playerId)), examples: lowMin.slice(0, 4).map((x) => `${s.players.get(x.l.playerId)?.name} ${x.l.date}: ${x.l.pts}/${x.l.reb}/${x.l.ast}, ${x.l.stl} stl ${x.l.blk} blk in ${Math.round(x.l.min)} min`) },
      rareLinesFailingGameScoreGate: rareFail,
      verification: { standoutCountsChecked: countChecked, standoutCountMismatches: countMismatch, featuredRankMismatches: pctMismatch },
    };
    fs.writeFileSync("research/full_audit/results/daily.json", JSON.stringify(out, null, 1));
    console.log("done", season);
  }
});
