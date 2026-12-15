/**
 * Everything COURT DNA computes from the normalized season: records, form, standout and trending lists,
 * pregame baselines and rolling windows. Pure and deterministic (no clock, no randomness), so the same
 * data always gives the same edition. Every rule here is also written out in plain words on the page that
 * uses it and in docs/live-data.md.
 */
import type { GameType, LiveGame, LiveSeason, PlayerGameLine, TeamGameLine } from "./types";
import { METRIC_BY_KEY, metricOver, type MetricKey } from "./metrics";

/** Regular season = regular-season games including NBA Cup group and knockout games played under 002 ids; the Cup final (006) does not count in records. */
export const REGULAR: readonly GameType[] = ["regular_season"];
export const POSTSEASON: readonly GameType[] = ["playoffs"];
/** Game types whose box scores are real competitive NBA games (no preseason, no All-Star exhibitions). */
export const COMPETITIVE: readonly GameType[] = ["regular_season", "cup_final", "play_in", "playoffs"];

interface SeasonIndex {
  linesByPlayer: Map<string, PlayerGameLine[]>;
  linesByGame: Map<string, PlayerGameLine[]>;
  teamLinesByGame: Map<string, TeamGameLine[]>;
  teamLinesByTeam: Map<string, TeamGameLine[]>;
  gamesByDate: Map<string, LiveGame[]>;
}

const indexCache = new WeakMap<LiveSeason, SeasonIndex>();

const byDateThenGame = (a: { date: string; gameId: string }, b: { date: string; gameId: string }) =>
  a.date === b.date ? a.gameId.localeCompare(b.gameId) : a.date.localeCompare(b.date);

export function seasonIndex(s: LiveSeason): SeasonIndex {
  const hit = indexCache.get(s);
  if (hit) return hit;
  const push = <K, V>(m: Map<K, V[]>, k: K, v: V) => {
    const a = m.get(k);
    if (a) a.push(v);
    else m.set(k, [v]);
  };
  const idx: SeasonIndex = { linesByPlayer: new Map(), linesByGame: new Map(), teamLinesByGame: new Map(), teamLinesByTeam: new Map(), gamesByDate: new Map() };
  for (const l of s.playerLines) {
    push(idx.linesByPlayer, l.playerId, l);
    push(idx.linesByGame, l.gameId, l);
  }
  for (const l of s.teamLines) {
    push(idx.teamLinesByGame, l.gameId, l);
    push(idx.teamLinesByTeam, l.teamId, l);
  }
  for (const g of s.games) push(idx.gamesByDate, g.date, g);
  for (const a of idx.linesByPlayer.values()) a.sort(byDateThenGame);
  for (const a of idx.teamLinesByTeam.values()) a.sort(byDateThenGame);
  indexCache.set(s, idx);
  return idx;
}

export function gamesOn(s: LiveSeason, date: string): LiveGame[] {
  return seasonIndex(s).gamesByDate.get(date) ?? [];
}

/** Dates that have any game on the schedule, ascending. */
export function scheduleDates(s: LiveSeason): string[] {
  return [...seasonIndex(s).gamesByDate.keys()].sort();
}

export function hasFinalScore(g: LiveGame): boolean {
  return g.status === "final" && g.homeScore != null && g.awayScore != null;
}

/** Latest date on or before `date` with at least one final game that has a box score. */
export function latestCompletedDate(s: LiveSeason, onOrBefore: string): string | null {
  const dates = scheduleDates(s).filter((d) => d <= onOrBefore).reverse();
  for (const d of dates) if (gamesOn(s, d).some(hasFinalScore)) return d;
  return null;
}

// ---------------------------------------------------------------------------------------------- team context

export interface TeamForm {
  teamId: string;
  wins: number;
  losses: number;
  home: { wins: number; losses: number };
  away: { wins: number; losses: number };
  /** Most recent first, at most 10 games. */
  last10: Array<{ gameId: string; date: string; win: boolean; margin: number | null; oppTeamId: string | null }>;
  /** Average scoring margin over `last10` (games with a known margin), with how many games it uses. */
  last10Margin: { value: number | null; games: number };
}

/**
 * A team's regular-season record from final games strictly before `beforeDate` (a team plays at most once a
 * day, so this excludes the game being previewed and anything after it).
 */
/** "7–3" for the games in `last10`, or "—" before a team has played. */
export function last10Record(f: TeamForm): string {
  if (!f.last10.length) return "—";
  const w = f.last10.filter((g) => g.win).length;
  return `${w}–${f.last10.length - w}`;
}

export function teamFormBefore(s: LiveSeason, teamId: string, beforeDate: string, scope: readonly GameType[] = REGULAR): TeamForm {
  const lines = (seasonIndex(s).teamLinesByTeam.get(teamId) ?? []).filter((l) => {
    if (l.date >= beforeDate || l.win == null) return false;
    const g = s.gamesById.get(l.gameId);
    return !!g && scope.includes(g.type);
  });
  const f: TeamForm = { teamId, wins: 0, losses: 0, home: { wins: 0, losses: 0 }, away: { wins: 0, losses: 0 }, last10: [], last10Margin: { value: null, games: 0 } };
  for (const l of lines) {
    if (l.win) f.wins++;
    else f.losses++;
    const side = l.home === true ? f.home : l.home === false ? f.away : null;
    if (side) {
      if (l.win) side.wins++;
      else side.losses++;
    }
  }
  f.last10 = lines.slice(-10).reverse().map((l) => ({ gameId: l.gameId, date: l.date, win: !!l.win, margin: l.plusMinus, oppTeamId: l.oppTeamId }));
  const margins = f.last10.map((g) => g.margin).filter((m): m is number => m != null);
  f.last10Margin = { value: margins.length ? margins.reduce((a, b) => a + b, 0) / margins.length : null, games: margins.length };
  return f;
}

// ---------------------------------------------------------------------------------------------- player context

export function playerLines(s: LiveSeason, playerId: string, scope: readonly GameType[] = REGULAR): PlayerGameLine[] {
  return (seasonIndex(s).linesByPlayer.get(playerId) ?? []).filter((l) => scope.includes(l.type));
}

export interface Baseline {
  games: number;
  values: Partial<Record<MetricKey, number | null>>;
}

/** A player's averages from their appearances of the same game type strictly before `beforeDate`. */
export function pregameBaseline(s: LiveSeason, playerId: string, beforeDate: string, type: GameType, keys: readonly MetricKey[]): Baseline {
  const prior = (seasonIndex(s).linesByPlayer.get(playerId) ?? []).filter((l) => l.date < beforeDate && l.type === type);
  const values: Baseline["values"] = {};
  for (const k of keys) values[k] = metricOver(k, prior);
  return { games: prior.length, values };
}

/** Minimum prior appearances before a "vs pregame average" comparison is shown. */
export const MIN_BASELINE_GAMES = 5;

export interface Performance {
  line: PlayerGameLine;
  game: LiveGame;
}

/** Final competitive games on a date, with their player lines. */
function finalLinesOn(s: LiveSeason, date: string): Performance[] {
  const idx = seasonIndex(s);
  const out: Performance[] = [];
  for (const g of gamesOn(s, date)) {
    if (!hasFinalScore(g) || !COMPETITIVE.includes(g.type)) continue;
    for (const line of idx.linesByGame.get(g.id) ?? []) out.push({ line, game: g });
  }
  return out;
}

/**
 * Rule: most points; ties broken by assists, then by the player's id (stable). Final games only. Used by the featured
 * story's early-season fallback (the top scorer); the Standout performances section uses standoutPerformancesOn.
 */
export function standoutsOn(s: LiveSeason, date: string, limit = 5): Performance[] {
  return finalLinesOn(s, date)
    .filter((p) => p.line.pts != null)
    .sort((a, b) => (b.line.pts! - a.line.pts!) || ((b.line.ast ?? -1) - (a.line.ast ?? -1)) || a.line.playerId.localeCompare(b.line.playerId))
    .slice(0, limit);
}

/** The box-score categories a standout can qualify in. */
export const STANDOUT_CATEGORIES = ["pts", "reb", "ast", "stl", "blk"] as const;
export type StandoutCategory = (typeof STANDOUT_CATEGORIES)[number];
/**
 * Qualifying numbers. Points, rebounds and assists use double figures (the double-double convention). Steals and blocks
 * use 5: no player reached 10 of either in 2026-27 through Dec 10 (7,843 player games; highs 7 and 8), while 5+ steals
 * (0.43% of games) and 5+ blocks (0.31%) are rarer than 10+ assists (1.98%), the rarest double-figure threshold. 4 was
 * rejected: 4+ steals is 1.94% of games and let routine pairings ("20 points and 4 steals") into the top five.
 */
export const STANDOUT_THRESHOLD: Record<StandoutCategory, number> = { pts: 10, reb: 10, ast: 10, stl: 5, blk: 5 };

export interface StandoutPerformance extends Performance {
  /** The categories this line reached its qualifying number in (STANDOUT_THRESHOLD), with its values, in STANDOUT_CATEGORIES order. */
  reached: Array<{ key: StandoutCategory; value: number }>;
  /** Player games this season (final games through the date, this one included) that reached every one of those values. */
  matching: number;
  /** All player games played this season through the date (the comparison pool). */
  pool: number;
}

const played = (l: PlayerGameLine) => l.min != null && l.min > 0;

/**
 * Standout performances rule (DNA Daily). Candidates: player lines from the date's final competitive games.
 * A line is eligible when it reached 10+ points, rebounds or assists, or 5+ steals or blocks (STANDOUT_THRESHOLD). For each, count this season's player games (final competitive games through the date, this one
 * included) that reached ALL of its qualifying numbers at once; fewer = rarer. No category is weighted: rarity
 * is the common scale. Ranking: fewest matching games; ties by more qualifying categories, then the larger
 * total of those numbers, then player id. `exclude` leaves one line out (the featured story) before ranking.
 */
export function standoutPerformancesOn(s: LiveSeason, date: string, limit = 5, exclude?: { gameId: string; playerId: string } | null): StandoutPerformance[] {
  const candidates = finalLinesOn(s, date).filter((p) => played(p.line) && !(exclude && p.line.gameId === exclude.gameId && p.line.playerId === exclude.playerId));
  if (!candidates.length) return [];
  const pool: PlayerGameLine[] = [];
  for (const g of s.games) {
    if (g.date > date || !hasFinalScore(g) || !COMPETITIVE.includes(g.type)) continue;
    for (const l of seasonIndex(s).linesByGame.get(g.id) ?? []) if (played(l)) pool.push(l);
  }
  const out: StandoutPerformance[] = [];
  for (const p of candidates) {
    const reached = STANDOUT_CATEGORIES.flatMap((key) => {
      const v = p.line[key];
      return v != null && v >= STANDOUT_THRESHOLD[key] ? [{ key, value: v }] : [];
    });
    if (!reached.length) continue;
    let matching = 0;
    for (const l of pool) if (reached.every((r) => (l[r.key] ?? -1) >= r.value)) matching++;
    out.push({ ...p, reached, matching, pool: pool.length });
  }
  const total = (x: StandoutPerformance) => x.reached.reduce((a, r) => a + r.value, 0);
  return out
    .sort((a, b) => (a.matching - b.matching) || (b.reached.length - a.reached.length) || (total(b) - total(a)) || a.line.playerId.localeCompare(b.line.playerId))
    .slice(0, limit);
}

const CATEGORY_WORD: Record<StandoutCategory, [string, string]> = { pts: ["point", "points"], reb: ["rebound", "rebounds"], ast: ["assist", "assists"], stl: ["steal", "steals"], blk: ["block", "blocks"] };
const MULTI = ["", "", "Double-double", "Triple-double", "Quadruple-double", "Quintuple-double"];

/**
 * The one-line reason shown for a standout, built only from its own box score and the counts above, e.g.
 * "Triple-double: 21 points, 10 rebounds and 11 assists. 5 of 8,412 player games this season reached all three."
 */
export function standoutReason(p: StandoutPerformance): string {
  const parts = p.reached.map((r) => `${r.value} ${CATEGORY_WORD[r.key][r.value === 1 ? 0 : 1]}`);
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
  const n = p.reached.length;
  // Double- and triple-double count only categories in double figures, so a 5-block game is never called one.
  const tens = p.reached.filter((r) => r.value >= 10).length;
  const head = tens >= 2 ? `${MULTI[tens]}: ${list}` : list.charAt(0).toUpperCase() + list.slice(1);
  const which = n === 1 ? "that many" : n === 2 ? "both" : `all ${["", "", "", "three", "four", "five"][n]}`;
  const fmt = (x: number) => x.toLocaleString("en-US");
  return `${head}. ${fmt(p.matching)} of ${fmt(p.pool)} player games this season reached ${which}.`;
}

const STAT_ABBR: Record<StandoutCategory, string> = { pts: "PTS", reb: "REB", ast: "AST", stl: "STL", blk: "BLK" };

/**
 * The compact stat line for the phone layout (display only): points, rebounds and assists always, then steals and
 * blocks only when they helped select the line. `key` marks the categories it qualified in, for emphasis.
 */
export function standoutStatLine(p: StandoutPerformance): Array<{ key: StandoutCategory; label: string; value: number | null; selected: boolean }> {
  const reached = new Set(p.reached.map((r) => r.key));
  return STANDOUT_CATEGORIES.filter((k) => k === "pts" || k === "reb" || k === "ast" || reached.has(k)).map((k) => ({ key: k, label: STAT_ABBR[k], value: p.line[k] ?? null, selected: reached.has(k) }));
}

/** The short rarity line for the phone layout: the same count as the reason, without restating the numbers. */
export function standoutRarityShort(p: StandoutPerformance): string {
  return p.matching === 1 ? "The only matching player-game this season" : `Only ${p.matching.toLocaleString("en-US")} matching player-games this season`;
}

/** How many of a date's competitive games are final (postponed and cancelled games aren't counted). */
export function slateProgress(s: LiveSeason, date: string): { final: number; total: number; awaitingBox: number } {
  const gs = gamesOn(s, date).filter((g) => COMPETITIVE.includes(g.type) && g.status !== "postponed" && g.status !== "cancelled");
  // A game counts as final for the rankings only once its player box score is in (the source can publish a final
  // score before the player lines); until then its lines can't be ranked.
  const idx = seasonIndex(s);
  const scored = gs.filter(hasFinalScore);
  const final = scored.filter((g) => (idx.linesByGame.get(g.id)?.length ?? 0) > 0).length;
  return { final, total: gs.length, awaitingBox: scored.length - final };
}

export interface FeaturedStory {
  kind: "above_average" | "top_scorer";
  performance: Performance;
  baseline: Baseline;
  /** points minus the pregame scoring average (only for above_average) */
  delta: number | null;
  /** The player's points in every game of that type through this one, for the chart. */
  series: Array<{ gameId: string; date: string; pts: number | null; current: boolean; oppTeamId: string | null; home: boolean | null }>;
}

/**
 * Rule: among final games on the date, the performance with the most points ABOVE the player's pregame
 * scoring average, for players with at least MIN_BASELINE_GAMES earlier appearances of the same game type;
 * ties by points, then player id. Early in the season, when nobody qualifies, the top scorer is featured
 * instead and labeled as such.
 */
export function featuredStory(s: LiveSeason, date: string): FeaturedStory | null {
  const perfs = finalLinesOn(s, date).filter((p) => p.line.pts != null);
  if (!perfs.length) return null;
  let best: { p: Performance; base: Baseline; delta: number } | null = null;
  for (const p of perfs) {
    const base = pregameBaseline(s, p.line.playerId, date, p.line.type, ["pts"]);
    const avg = base.values.pts;
    if (base.games < MIN_BASELINE_GAMES || avg == null) continue;
    const delta = p.line.pts! - avg;
    if (
      !best ||
      delta > best.delta ||
      (delta === best.delta && (p.line.pts! > best.p.line.pts! || (p.line.pts === best.p.line.pts && p.line.playerId < best.p.line.playerId)))
    ) best = { p, base, delta };
  }
  const chosen = best ?? (() => {
    const top = standoutsOn(s, date, 1)[0];
    return top ? { p: top, base: pregameBaseline(s, top.line.playerId, date, top.line.type, ["pts"]), delta: null } : null;
  })();
  if (!chosen) return null;
  const series = (seasonIndex(s).linesByPlayer.get(chosen.p.line.playerId) ?? [])
    .filter((l) => l.type === chosen.p.line.type && l.date <= date)
    .map((l) => ({ gameId: l.gameId, date: l.date, pts: l.pts, current: l.gameId === chosen.p.line.gameId, oppTeamId: l.oppTeamId ?? null, home: l.home ?? null }));
  return { kind: best ? "above_average" : "top_scorer", performance: chosen.p, baseline: chosen.base, delta: chosen.delta, series };
}

export interface TrendRow {
  playerId: string;
  teamId: string;
  recent: { games: number; ppg: number; mpg: number | null };
  prior: { games: number; ppg: number };
  delta: number;
  lastDate: string;
}

export const TREND_RECENT = 5;
export const TREND_MIN_PRIOR = 10;
export const TREND_ACTIVE_DAYS = 7;

/**
 * Rule: regular-season games through `date`. Recent = a player's last 5 appearances; prior = every earlier
 * appearance (at least 10), so the two samples never overlap. Change = recent points per game minus prior
 * points per game. Only players whose latest appearance is within 7 days of the date are listed. Risers
 * sort by change (largest first), fallers by change (most negative first); ties by recent minutes per game,
 * then player id.
 */
export function trendingAsOf(s: LiveSeason, date: string, limit = 5): { risers: TrendRow[]; fallers: TrendRow[] } {
  const rows: TrendRow[] = [];
  const cutoff = shiftDate(date, -TREND_ACTIVE_DAYS);
  for (const [playerId, all] of seasonIndex(s).linesByPlayer) {
    const lines = all.filter((l) => l.type === "regular_season" && l.date <= date && l.pts != null);
    if (lines.length < TREND_RECENT + TREND_MIN_PRIOR) continue;
    const last = lines[lines.length - 1];
    if (last.date < cutoff) continue;
    const recent = lines.slice(-TREND_RECENT);
    const prior = lines.slice(0, -TREND_RECENT);
    const rppg = metricOver("pts", recent)!;
    const pppg = metricOver("pts", prior)!;
    rows.push({
      playerId,
      teamId: last.teamId,
      recent: { games: recent.length, ppg: rppg, mpg: metricOver("min", recent) },
      prior: { games: prior.length, ppg: pppg },
      delta: rppg - pppg,
      lastDate: last.date,
    });
  }
  const tie = (a: TrendRow, b: TrendRow) => ((b.recent.mpg ?? 0) - (a.recent.mpg ?? 0)) || a.playerId.localeCompare(b.playerId);
  const risers = rows.filter((r) => r.delta > 0).sort((a, b) => (b.delta - a.delta) || tie(a, b)).slice(0, limit);
  const fallers = rows.filter((r) => r.delta < 0).sort((a, b) => (a.delta - b.delta) || tie(a, b)).slice(0, limit);
  return { risers, fallers };
}

function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------------------------- windows

export type WindowKey = "5" | "10" | "20" | "season";
export const WINDOWS: readonly { key: WindowKey; label: string; n: number | null }[] = [
  { key: "5", label: "Last 5", n: 5 },
  { key: "10", label: "Last 10", n: 10 },
  { key: "20", label: "Last 20", n: 20 },
  { key: "season", label: "Season", n: null },
];

export function isWindowKey(v: string | null | undefined): v is WindowKey {
  return v === "5" || v === "10" || v === "20" || v === "season";
}

/**
 * The window ending at appearance `endIndex` (inclusive): the last n appearances, or every appearance through
 * it for "season". `previous` is the n appearances just before it (non-overlapping), null for season or when
 * there aren't n earlier appearances.
 */
export function windowAt<T>(lines: readonly T[], endIndex: number, n: number | null): { current: T[]; previous: T[] | null; complete: boolean } {
  const end = Math.min(Math.max(endIndex, -1), lines.length - 1);
  if (n == null) return { current: lines.slice(0, end + 1), previous: null, complete: true };
  const start = Math.max(0, end - n + 1);
  const current = lines.slice(start, end + 1);
  const prevStart = start - n;
  return { current, previous: prevStart >= 0 ? lines.slice(prevStart, start) : null, complete: current.length === n };
}

/**
 * Player Evolution's starting window when the URL doesn't choose one: the longest of Last 10 / Last 5 that can be
 * compared with the same number of games before it (ending at `endIndex`), otherwise the season. Never opens on
 * a comparison that can't be made when a shorter one can.
 */
export function defaultWindow<T>(lines: readonly T[], endIndex: number): WindowKey {
  for (const k of ["10", "5"] as const) if (windowAt(lines, endIndex, Number(k)).previous) return k;
  return "season";
}

/** Rolling series for a metric: one point per appearance, the window ending at that game (null until the window is full). */
export function rollingSeries(lines: readonly PlayerGameLine[], key: MetricKey, n: number | null): Array<number | null> {
  return lines.map((_, i) => {
    const w = windowAt(lines, i, n);
    return n != null && !w.complete ? null : metricOver(key, w.current);
  });
}

export function metricLabel(key: MetricKey): string {
  return METRIC_BY_KEY[key].label;
}
