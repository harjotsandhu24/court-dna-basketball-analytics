import * as llimllib from "@/lib/live/sources/llimllib";
import { playerGames, teamGames, PLAYER_GAME_COLUMNS, TEAM_GAME_COLUMNS } from "@/lib/style/llimllibRows";
import bridge from "@/lib/live/data/historical-bridge.json";
import pool from "@/lib/gameMatch/pool.json";
import { calibrateResemblance, runBacktest, type BacktestGame } from "@/lib/gameMatch/backtest";
import type { Pool } from "@/lib/gameMatch/model";

/**
 * QA only (404 in production): runs the Daily DNA Match backtest on the real 2025-26 regular season from the same free
 * source the live pages use. Read-only; returns the calibration values and evaluation metrics as JSON.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (process.env.VERCEL_ENV === "production") return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const evalSample = Math.min(3000, Math.max(50, Number(url.searchParams.get("n")) || 600));
  const season = 2026;
  const t0 = Date.now();
  const [pgl, tgl] = await Promise.all([llimllib.readTable("player_game_logs", season, PLAYER_GAME_COLUMNS), llimllib.readTable("team_game_logs", season, TEAM_GAME_COLUMNS)]);
  const players = playerGames(pgl).rows;
  const teams = teamGames(tgl).rows;
  const teamBy = new Map(teams.map((t) => [`${t.gameId}_${t.teamId}`, t]));
  const map = (bridge as unknown as { map: Record<string, [string, string, string]> }).map;
  const games: BacktestGame[] = [];
  let unmapped = 0;
  for (const p of players) {
    const t = teamBy.get(`${p.gameId}_${p.teamId}`);
    const o = t ? teamBy.get(`${p.gameId}_${t.oppTeamId}`) : undefined;
    if (!t || !o) continue;
    const id = map[p.playerId]?.[0];
    if (!id) {
      unmapped++;
      continue;
    }
    games.push({ gameId: p.gameId, playerId: id, date: p.date, player: p, team: t, opp: o });
  }
  if (url.searchParams.get("part") === "resemblance") {
    return Response.json({ season, unmappedPlayerGames: unmapped, seconds: (Date.now() - t0) / 1000, ...calibrateResemblance(games, pool as unknown as Pool) });
  }
  const num = (k: string) => (url.searchParams.has(k) ? Number(url.searchParams.get(k)) : null);
  const eligibility = num("minMinutes") != null ? { minMinutes: num("minMinutes")!, minPlays: num("minPlays") ?? 12, minFga: num("minFga") ?? 8 } : undefined;
  const result = runBacktest(games, pool as unknown as Pool, { evalSample, eligibility, skipGrid: url.searchParams.get("grid") === "0" });
  return Response.json({ season, source: "llimllib/nba_data player_game_logs + team_game_logs", unmappedPlayerGames: unmapped, seconds: (Date.now() - t0) / 1000, ...result });
}
