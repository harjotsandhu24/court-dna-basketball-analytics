/**
 * TEST-ONLY synthetic season builder. These rows are invented to exercise edge cases; they are never used
 * by the app, a preview or production (the app has no fixture fallback).
 */
import { assembleSeason, type AssembledSeason } from "@/lib/live/assemble";
import { normalizePlayers, normalizeTeamLines, normalizeTeams, type Row } from "@/lib/live/normalize";

export const T = { BOS: "1610612738", NYK: "1610612752", LAL: "1610612747", GSW: "1610612744" };

export interface FixtureGame {
  id: string;
  date: string;
  home: string;
  away: string;
  status?: "scheduled" | "in_progress" | "final";
  statusText?: string;
  start?: string | null;
  type?: string;
  /** [homePts, awayPts]; omit for no box score */
  score?: [number, number];
}

export interface FixtureLine {
  game: string;
  player: string;
  team: string;
  pts: number | null;
  min?: number;
  fgm?: number;
  fga?: number;
  fg3m?: number;
  fg3a?: number;
  ftm?: number;
  fta?: number;
  ast?: number;
  reb?: number;
  tov?: number;
  stl?: number;
  blk?: number;
  oreb?: number;
  dreb?: number;
  pf?: number;
}

const D = (s: string) => new Date(`${s}T00:00:00Z`);

export function buildSeason(games: FixtureGame[], lines: FixtureLine[], opts: { players?: Record<string, string>; checkedAt?: string; updated?: string } = {}): AssembledSeason {
  const scheduleRows: Row[] = games.map((g) => ({
    season: 2027,
    game_id: g.id,
    game_date: D(g.date),
    start_time: g.start === undefined ? new Date(`${g.date}T23:30:00Z`) : g.start,
    game_type: g.type ?? "regular_season",
    home_team_id: g.home,
    away_team_id: g.away,
    neutral_site: false,
    status: g.status ?? (g.score ? "final" : "scheduled"),
    status_text: g.statusText ?? (g.score ? "Final" : "7:30 pm ET"),
    label: null,
    sub_label: null,
    arena_name: "Arena",
    arena_city: "City",
  }));
  const played = games.filter((g) => g.score);
  const gameRows: Row[] = played.map((g) => ({ season: 2027, game_id: g.id, game_date: D(g.date), game_type: g.type ?? "regular_season", home_team_id: g.home, away_team_id: g.away, neutral_site: false }));
  const teamRows: Row[] = played.flatMap((g) => {
    const [h, a] = g.score!;
    const base = { game_date: D(g.date), min: 48, fgm: 40, fga: 85, fg3m: 12, fg3a: 35, ftm: 15, fta: 20, reb: 44, ast: 25, tov: 13, poss: 100 };
    return [
      { ...base, game_id: g.id, team_id: g.home, opp_team_id: g.away, home: true, win: h > a, pts: h, plus_minus: h - a },
      { ...base, game_id: g.id, team_id: g.away, opp_team_id: g.home, home: false, win: a > h, pts: a, plus_minus: a - h },
    ];
  });
  const playerRows: Row[] = lines.map((l) => {
    const g = games.find((x) => x.id === l.game)!;
    const home = l.team === g.home;
    const [h, a] = g.score ?? [0, 0];
    return {
      season: 2027, game_id: l.game, player_id: l.player, team_id: l.team, opp_team_id: home ? g.away : g.home, game_date: D(g.date), home, win: home ? h > a : a > h,
      min: l.min ?? 30, pts: l.pts, fgm: l.fgm ?? 8, fga: l.fga ?? 16, fg3m: l.fg3m ?? 2, fg3a: l.fg3a ?? 6, ftm: l.ftm ?? 4, fta: l.fta ?? 5,
      oreb: l.oreb ?? 1, dreb: l.dreb ?? 4, reb: l.reb ?? 5, ast: l.ast ?? 4, tov: l.tov ?? 2, stl: l.stl ?? 1, blk: l.blk ?? 0, pf: l.pf ?? 2, plus_minus: 0,
    };
  });
  const teams = normalizeTeams([
    { season: 2027, team_id: T.BOS, nba_abbrev: "BOS", full_name: "Boston Celtics", is_nba: true },
    { season: 2027, team_id: T.NYK, nba_abbrev: "NYK", full_name: "New York Knicks", is_nba: true },
    { season: 2027, team_id: T.LAL, nba_abbrev: "LAL", full_name: "Los Angeles Lakers", is_nba: true },
    { season: 2027, team_id: T.GSW, nba_abbrev: "GSW", full_name: "Golden State Warriors", is_nba: true },
  ]);
  const players = normalizePlayers(Object.entries(opts.players ?? {}).map(([player_id, name]) => ({ season: 2027, player_id, name })));
  return assembleSeason(
    { season: 2027, teams, players, teamLines: normalizeTeamLines(teamRows), scheduleRows, gameRows, playerRows },
    {
      provider: "test",
      providerLabel: "test fixture",
      checkedAt: opts.checkedAt ?? "2026-11-28T20:00:00Z",
      datasetUpdated: { games: opts.updated ?? "2026-11-28T12:43:00Z", game_events: null },
      shotsEnabled: false,
    },
  );
}

/** Generates a run of games for one team pair on consecutive days. */
export function series(n: number, startDay: string, idBase = 100): FixtureGame[] {
  const [y, m, d] = startDay.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const date = new Date(Date.UTC(y, m - 1, d + i)).toISOString().slice(0, 10);
    return { id: `00226${String(idBase + i).padStart(5, "0")}`, date, home: i % 2 ? T.NYK : T.BOS, away: i % 2 ? T.BOS : T.NYK, score: [100 + (i % 3), 98] as [number, number] };
  });
}
