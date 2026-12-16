import "server-only";
/**
 * Game Shooting DNA, server side: one player's located shots in one game and in his other games this season, from the
 * same play-by-play as Game DNA. The comparison baseline is his games before this one (what was "usual" entering the
 * game); the whole season with this game left out is offered as a labelled retrospective view.
 */
import { playerLines } from "./derive";
import { playerShotProfile } from "./events";
import { getLiveSeason, liveConfig } from "./snapshot";
import { packShots } from "./pbp";
import type { LiveShot } from "./types";
import { MIN_BASE_GAMES, MIN_BASE_SHOTS, MIN_GAME_SHOTS, seedOf, testGame, verdictFor, zoneCountsOf, type Verdict } from "../gameShooting";

export const GAME_SHOOTING_VERSION = 1;

export interface GameShootingBaseline {
  games: number;
  minutes: number;
  shots: number;
  z: number[];
  /** packed located shots (historical shot-file format) for the court */
  packed: string;
  p: number | null;
  verdict: Verdict;
  usual: number[] | null;
}
export interface GameShootingPayload {
  v: number;
  gameId: string;
  playerId: string;
  date: string;
  minutes: number;
  game: { shots: number; z: number[]; m: number[]; packed: string; boxFga: number };
  before: GameShootingBaseline;
  season: GameShootingBaseline;
}

export type GameShootingResult = { ok: true; payload: GameShootingPayload } | { ok: false; reason: "disabled" | "no_game" | "no_shots" };

function baseline(gameShots: number[], shots: LiveShot[], games: number, minutes: number, seed: number): GameShootingBaseline {
  const { z } = zoneCountsOf(shots);
  const n = gameShots.reduce((a, b) => a + b, 0);
  const t = n >= MIN_GAME_SHOTS && shots.length >= MIN_BASE_SHOTS && games >= MIN_BASE_GAMES ? testGame(gameShots, z, seed) : null;
  return { games, minutes: Math.round(minutes), shots: shots.length, z, packed: packShots(shots), p: t?.p ?? null, verdict: verdictFor(n, shots.length, games, t), usual: t?.usual ?? null };
}

export async function gameShootingFor(gameId: string, playerId: string, season?: number): Promise<GameShootingResult> {
  const cfg = liveConfig();
  if (cfg.provider === "off") return { ok: false, reason: "disabled" };
  const s = await getLiveSeason(season);
  if (!cfg.shots || !s.capabilities.shots) return { ok: false, reason: "no_shots" };
  const lines = playerLines(s, playerId);
  const line = lines.find((l) => l.gameId === gameId);
  if (!line) return { ok: false, reason: "no_game" };
  const prof = await playerShotProfile(s.season, playerId, lines);
  const byGame = new Map<string, LiveShot[]>();
  for (const sh of prof.shots) (byGame.get(sh.gameId) ?? byGame.set(sh.gameId, []).get(sh.gameId)!).push(sh);
  const tonight = byGame.get(gameId) ?? [];
  const g = zoneCountsOf(tonight);
  // Before this game: earlier dates only (a same-day game can't be "before"). Retrospective: every other game.
  const before = lines.filter((l) => l.date < line.date);
  const others = lines.filter((l) => l.gameId !== gameId);
  const shotsOf = (ls: typeof lines) => ls.flatMap((l) => byGame.get(l.gameId) ?? []);
  const mins = (ls: typeof lines) => ls.reduce((a, l) => a + (l.min ?? 0), 0);
  const seed = seedOf(`${gameId}|${playerId}`);
  return {
    ok: true,
    payload: {
      v: GAME_SHOOTING_VERSION,
      gameId,
      playerId,
      date: line.date,
      minutes: line.min ?? 0,
      game: { shots: tonight.length, z: g.z, m: g.m, packed: packShots(tonight), boxFga: line.fga ?? 0 },
      before: baseline(g.z, shotsOf(before), before.length, mins(before), seed),
      season: baseline(g.z, shotsOf(others), others.length, mins(others), seed ^ 0x5bd1e995),
    },
  };
}
