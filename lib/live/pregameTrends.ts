/**
 * Pregame player trends: for each team in an upcoming game, the players producing more and less lately in points,
 * rebounds and assists. Used on the pregame Game DNA page.
 *
 * Rules (documented in docs/pregame-trends.md):
 *  - Only regular-season games played BEFORE the game's date count (no future data, the previewed game never counts).
 *  - A player belongs to a team when his latest such game was for that team, within 7 days of the game date (the
 *    same activity rule as DNA Daily's trends). This is a recent-trend list, not a lineup or injury report.
 *  - Recent = his last 5 games; earlier = every game before those (at least 10), the same windows as DNA Daily.
 *  - Minutes: at least 15 minutes per game in both windows, so a bench player's 2-point swing can't lead.
 *  - Each stat: percentage change = (recent avg - earlier avg) / earlier avg. When the earlier average is below a
 *    floor (points 3, rebounds 1, assists 1) the percentage isn't shown (it would be huge and misleading); the two
 *    averages are shown instead. A stat with a missing value in either window is "unavailable", never zero.
 *  - Ranking ("production score"): the sum over points, rebounds and assists of the change in per-game average
 *    divided by sqrt(k * earlier average + 1), with k = 2.2 for points (points come in 1s, 2s and 3s) and 1 for
 *    rebounds and assists. That puts each stat on a comparable, count-noise scale, so a jump from 0.5 to 1.5 assists
 *    can't outrank a jump from 12 to 18 points. A player needs a score of at least +0.75 to be "producing more" and
 *    at most -0.75 to be "producing less"; the top two each way are shown, so a player is never on both lists.
 */
import { seasonIndex, TREND_ACTIVE_DAYS, TREND_MIN_PRIOR, TREND_RECENT } from "./derive";
import { metricOver } from "./metrics";
import type { LiveSeason, PlayerGameLine } from "./types";

export const PREGAME_MIN_MPG = 15;
export const PREGAME_SCORE_MIN = 0.75;
const FLOOR = { pts: 3, reb: 1, ast: 1 } as const;
const K = { pts: 2.2, reb: 1, ast: 1 } as const;
export type TrendStat = keyof typeof FLOOR;
export const TREND_STATS: readonly TrendStat[] = ["pts", "reb", "ast"];

export interface StatChange {
  recent: number | null;
  earlier: number | null;
  /** Percentage change, or null when it can't be stated honestly (missing data or a tiny earlier average). */
  pct: number | null;
}

export interface PregameTrend {
  playerId: string;
  teamId: string;
  recentGames: number;
  earlierGames: number;
  recentMpg: number;
  lastDate: string;
  stats: Record<TrendStat, StatChange>;
  score: number;
}

export interface TeamTrends {
  teamId: string;
  up: PregameTrend[];
  down: PregameTrend[];
  /** Players who met the game and minutes rules (the pool the lists were drawn from). */
  eligible: number;
}

function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function statChange(recent: number | null, earlier: number | null, stat: TrendStat): StatChange {
  if (recent == null || earlier == null) return { recent, earlier, pct: null };
  const pct = earlier >= FLOOR[stat] ? ((recent - earlier) / earlier) * 100 : null;
  return { recent, earlier, pct };
}

/** The production score for one player (see the file comment); null when any of the three stats is missing. */
export function productionScore(stats: Record<TrendStat, StatChange>): number | null {
  let s = 0;
  for (const k of TREND_STATS) {
    const { recent, earlier } = stats[k];
    if (recent == null || earlier == null) return null;
    s += (recent - earlier) / Math.sqrt(K[k] * earlier + 1);
  }
  return s;
}

/** One player's trend from his games before `date`, or null when he doesn't meet the rules. */
export function playerTrend(lines: readonly PlayerGameLine[], date: string): PregameTrend | null {
  const before = lines.filter((l) => l.type === "regular_season" && l.date < date && l.min != null && l.min > 0);
  if (before.length < TREND_RECENT + TREND_MIN_PRIOR) return null;
  const last = before[before.length - 1];
  if (last.date < shiftDate(date, -TREND_ACTIVE_DAYS)) return null;
  const recent = before.slice(-TREND_RECENT);
  const earlier = before.slice(0, -TREND_RECENT);
  const rm = metricOver("min", recent);
  const em = metricOver("min", earlier);
  if (rm == null || em == null || rm < PREGAME_MIN_MPG || em < PREGAME_MIN_MPG) return null;
  const stats = Object.fromEntries(TREND_STATS.map((k) => [k, statChange(metricOver(k, recent), metricOver(k, earlier), k)])) as Record<TrendStat, StatChange>;
  const score = productionScore(stats);
  if (score == null) return null;
  return { playerId: last.playerId, teamId: last.teamId, recentGames: recent.length, earlierGames: earlier.length, recentMpg: rm, lastDate: last.date, stats, score };
}

/** Up to two players producing more and two producing less for one team, before `date`. */
export function teamTrendsBefore(s: LiveSeason, teamId: string, date: string, perSide = 2): TeamTrends {
  const out: PregameTrend[] = [];
  for (const [, all] of seasonIndex(s).linesByPlayer) {
    const t = playerTrend(all, date);
    if (t && t.teamId === teamId) out.push(t);
  }
  const tie = (a: PregameTrend, b: PregameTrend) => b.recentMpg - a.recentMpg || a.playerId.localeCompare(b.playerId);
  const up = out.filter((t) => t.score >= PREGAME_SCORE_MIN).sort((a, b) => b.score - a.score || tie(a, b)).slice(0, perSide);
  const down = out.filter((t) => t.score <= -PREGAME_SCORE_MIN).sort((a, b) => a.score - b.score || tie(a, b)).slice(0, perSide);
  return { teamId, up, down, eligible: out.length };
}

/**
 * Which stats moved, in words. Each stat's move uses the same scaled change as the ranking: |change| / sqrt(k * earlier
 * + 1) of at least 0.3 counts as up or down; smaller moves are "steady" and not mentioned. The driver is the biggest
 * move in the direction the player is listed under. The sentence only describes the two windows; it's not a forecast.
 */
export const STAT_MOVE_MIN = 0.3;
export type StatMove = "up" | "down" | "steady" | "unknown";
const NOUN: Record<TrendStat, string> = { pts: "scoring", reb: "rebounding", ast: "assists" };

export function statMoves(t: Pick<PregameTrend, "stats">): Record<TrendStat, { move: StatMove; scaled: number | null }> {
  const out = {} as Record<TrendStat, { move: StatMove; scaled: number | null }>;
  for (const k of TREND_STATS) {
    const { recent, earlier } = t.stats[k];
    if (recent == null || earlier == null) {
      out[k] = { move: "unknown", scaled: null };
      continue;
    }
    const scaled = (recent - earlier) / Math.sqrt(K[k] * earlier + 1);
    out[k] = { move: scaled >= STAT_MOVE_MIN ? "up" : scaled <= -STAT_MOVE_MIN ? "down" : "steady", scaled };
  }
  return out;
}

function joinNouns(ks: TrendStat[]): string {
  const w = ks.map((k) => NOUN[k]);
  return w.length <= 1 ? w.join("") : `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`;
}

export function trendSummary(t: Pick<PregameTrend, "stats" | "score">): { text: string; driver: TrendStat | null; up: TrendStat[]; down: TrendStat[]; mixed: boolean } {
  const mv = statMoves(t);
  const up = TREND_STATS.filter((k) => mv[k].move === "up").sort((a, b) => mv[b].scaled! - mv[a].scaled!);
  const down = TREND_STATS.filter((k) => mv[k].move === "down").sort((a, b) => mv[a].scaled! - mv[b].scaled!);
  const listedUp = t.score > 0;
  const driver = (listedUp ? up[0] : down[0]) ?? null;
  const verb = (ks: TrendStat[], dir: "up" | "down") => `${joinNouns(ks)} ${ks.length > 1 || ks[0] === "ast" ? "are" : "is"} ${dir}`;
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  let text: string;
  if (up.length && down.length) {
    const [first, second] = listedUp ? [verb(up, "up"), verb(down, "down")] : [verb(down, "down"), verb(up, "up")];
    text = `${cap(first)}, but ${second}.`;
  } else if (up.length) text = `${cap(verb(up, "up"))} over his last five games.`;
  else if (down.length) text = `${cap(verb(down, "down"))} over his last five games.`;
  else text = listedUp ? "Small gains in points, rebounds and assists add up." : "Small drops in points, rebounds and assists add up.";
  return { text, driver, up, down, mixed: up.length > 0 && down.length > 0 };
}
