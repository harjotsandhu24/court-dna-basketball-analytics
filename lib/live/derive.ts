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
 * Rule: most points; ties broken by assists, then by the player's id (stable). Final games only. The Standout
 * performances section uses standoutPerformancesOn and the featured cards use featuredPerformances.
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
 * total of those numbers, then player id. `exclude` leaves lines out of the list before ranking: DNA Daily passes its
 * featured performances (owner, Dec 15: a featured game isn't repeated in Standouts; the next-rarest lines fill the
 * places). Excluded lines stay in the season pool, so every count and the order of the rest are unchanged, and the
 * qualification thresholds never move.
 */
export function standoutPerformancesOn(s: LiveSeason, date: string, limit = 5, exclude?: { gameId: string; playerId: string } | ReadonlyArray<{ gameId: string; playerId: string }> | null): StandoutPerformance[] {
  const ex = exclude == null ? [] : Array.isArray(exclude) ? exclude : [exclude as { gameId: string; playerId: string }];
  const candidates = finalLinesOn(s, date).filter((p) => played(p.line) && !ex.some((e) => p.line.gameId === e.gameId && p.line.playerId === e.playerId));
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

/**
 * Game Score (John Hollinger's public box-score formula): PTS + 0.4 FGM - 0.7 FGA - 0.4 (FTA - FTM) + 0.7 OREB
 * + 0.3 DREB + STL + 0.7 AST + 0.7 BLK - 0.4 PF - TOV. Null when any input is missing (never guessed).
 */
export function gameScore(l: PlayerGameLine): number | null {
  const v = [l.pts, l.fgm, l.fga, l.fta, l.ftm, l.oreb, l.dreb, l.stl, l.ast, l.blk, l.pf, l.tov];
  if (v.some((x) => x == null)) return null;
  return l.pts! + 0.4 * l.fgm! - 0.7 * l.fga! - 0.4 * (l.fta! - l.ftm!) + 0.7 * l.oreb! + 0.3 * l.dreb! + l.stl! + 0.7 * l.ast! + 0.7 * l.blk! - 0.4 * l.pf! - l.tov!;
}

/** Featured performances rule (owner-approved Dec 14, 2026; rules A and B; no rule C). */
export const FEATURED_RULE = {
  /** A: Game Score in the top 0.5% of this season's player games through the date. */
  exceptionalPercentile: 99.5,
  /** B: Game Score in the top 2.5% ... */
  strongPercentile: 97.5,
  /** ... and a Standout line (existing rarity count, unchanged) matched by at most 0.1% of those games. */
  rareShare: 0.001,
  maxCards: 3,
  /**
   * Rare-skill route (owner-approved Dec 30, 2026; research/daily_selection/compare.audit.ts): cards chosen by rules A
   * and B keep their slots; any slot left (up to maxCards) goes to a line whose rebounds, assists, steals plus blocks,
   * or points over par was reached by at most this share of the season's player games so far.
   */
  skillShare: 0.001,
  /** Early season: until the season has this many player games, percentiles are unstable and one fallback card is shown. */
  minPool: 1000,
} as const;

export type SkillKey = "reb" | "ast" | "stocks" | "efficiency";
export interface FeaturedSkill {
  key: SkillKey;
  /** The line's value: rebounds, assists, steals plus blocks, or points over par (one decimal). */
  value: number;
  /** Player games this season through the date at or above that value (this one included). */
  matching: number;
  pool: number;
}
/** Points over par: points minus what the season's league scoring per shooting attempt would give on his attempts. */
const shootingAttempts = (l: PlayerGameLine) => (l.fga ?? 0) + 0.44 * (l.fta ?? 0);
const skillValue = (k: SkillKey, l: PlayerGameLine, perAttempt: number): number | null => {
  if (k === "reb") return l.reb ?? null;
  if (k === "ast") return l.ast ?? null;
  if (k === "stocks") return l.stl == null || l.blk == null ? null : l.stl + l.blk;
  return l.pts == null || l.fga == null || l.fta == null ? null : Math.round((l.pts - perAttempt * shootingAttempts(l)) * 10) / 10;
};
export const SKILL_KEYS: readonly SkillKey[] = ["reb", "ast", "stocks", "efficiency"];

export interface FeaturedStory {
  /** exceptional = rule A; rare = rule B (and not A); skill = the rare-skill route; fallback = nobody qualified, or too early in the season */
  kind: "exceptional" | "rare" | "skill" | "fallback";
  /** The rare-skill line that selected the card (kind "skill" only): its value and how many games reached it. */
  skill: FeaturedSkill | null;
  performance: Performance;
  gameScore: number;
  /** Share (0-100) of this season's player games through the date with a lower Game Score. */
  percentile: number;
  /** This season's player games through the date with a strictly higher Game Score (0 = the season's best so far). */
  higher: number;
  /** The line's Standout entry (rarity count) when it reached a Standout threshold, else null. */
  standout: StandoutPerformance | null;
  /** Player games this season through the date (the comparison pool for the percentile). */
  pool: number;
  /** Supporting context only: the pregame scoring baseline and points above it (null under MIN_BASELINE_GAMES). */
  baseline: Baseline;
  delta: number | null;
  /** The player's points in every game of that type through this one, for the chart. */
  series: Array<{ gameId: string; date: string; pts: number | null; current: boolean; oppTeamId: string | null; home: boolean | null }>;
}

/**
 * Featured performances for a date (DNA Daily). Candidates: played lines from the date's final competitive games
 * with a Game Score. Percentiles are chronological: the pool is this season's played player games in final
 * competitive games on or before the date (the same pool as the Standout rarity count).
 * Qualifies: (A) percentile >= 99.5, or (B) percentile >= 97.5 and a Standout line matched by <= 0.1% of the pool.
 * Order: Game Score, then rarer (fewer matching games), then player id. At most 3. If nobody qualifies, or the pool
 * is under FEATURED_RULE.minPool, one card: the highest Game Score. Points above average never selects anyone.
 */
export function featuredPerformances(s: LiveSeason, date: string): FeaturedStory[] {
  const candidates = finalLinesOn(s, date).filter((p) => played(p.line) && gameScore(p.line) != null);
  if (!candidates.length) return [];
  const scores: number[] = [];
  const poolLines: PlayerGameLine[] = [];
  for (const g of s.games) {
    if (g.date > date || !hasFinalScore(g) || !COMPETITIVE.includes(g.type)) continue;
    for (const l of seasonIndex(s).linesByGame.get(g.id) ?? []) {
      const gs = played(l) ? gameScore(l) : null;
      if (gs != null) { scores.push(gs); poolLines.push(l); }
    }
  }
  scores.sort((a, b) => a - b);
  const below = (x: number) => { let lo = 0, hi = scores.length; while (lo < hi) { const m = (lo + hi) >> 1; if (scores[m] < x) lo = m + 1; else hi = m; } return lo; };
  const above = (x: number) => { let lo = 0, hi = scores.length; while (lo < hi) { const m = (lo + hi) >> 1; if (scores[m] <= x) lo = m + 1; else hi = m; } return lo; };
  const rarity = new Map(standoutPerformancesOn(s, date, Infinity).map((p) => [`${p.line.gameId}|${p.line.playerId}`, p]));
  const rows = candidates.map((p) => {
    const gs = gameScore(p.line)!;
    const percentile = (100 * below(gs)) / scores.length;
    const higher = scores.length - above(gs);
    const standout = rarity.get(`${p.line.gameId}|${p.line.playerId}`) ?? null;
    const a = percentile >= FEATURED_RULE.exceptionalPercentile;
    const b = percentile >= FEATURED_RULE.strongPercentile && !!standout && standout.matching / standout.pool <= FEATURED_RULE.rareShare;
    return { p, gs, percentile, higher, standout, kind: (a ? "exceptional" : b ? "rare" : null) as FeaturedStory["kind"] | null };
  });
  const order = (x: (typeof rows)[number], y: (typeof rows)[number]) =>
    (y.gs - x.gs) || ((x.standout?.matching ?? Infinity) - (y.standout?.matching ?? Infinity)) || x.p.line.playerId.localeCompare(y.p.line.playerId);
  rows.sort(order);
  const early = scores.length < FEATURED_RULE.minPool;
  const qualified: ((typeof rows)[number] & { skill?: FeaturedSkill | null })[] = (early ? [] : rows.filter((r) => r.kind)).slice(0, FEATURED_RULE.maxCards);
  // Rare-skill route: open slots go to the rarest rebounding, playmaking, defensive or efficient-scoring lines (one per
  // player; never a player already featured), rarest first, then Game Score. A missing count never qualifies.
  if (!early && qualified.length < FEATURED_RULE.maxCards) {
    const perAttempt = poolLines.reduce((a, l) => a + (l.pts ?? 0), 0) / Math.max(1e-9, poolLines.reduce((a, l) => a + shootingAttempts(l), 0));
    const sortedBy = new Map(SKILL_KEYS.map((k) => [k, poolLines.map((l) => skillValue(k, l, perAttempt)).filter((v): v is number => v != null).sort((a, b) => a - b)]));
    const atLeast = (arr: number[], x: number) => { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < x) lo = m + 1; else hi = m; } return arr.length - lo; };
    const taken = new Set(qualified.map((r) => r.p.line.playerId));
    const extra = rows.flatMap((r) => {
      if (taken.has(r.p.line.playerId)) return [];
      let best: FeaturedSkill | null = null;
      for (const k of SKILL_KEYS) {
        const v = skillValue(k, r.p.line, perAttempt);
        if (v == null || v <= 0) continue;
        const matching = atLeast(sortedBy.get(k)!, v);
        if (matching / scores.length <= FEATURED_RULE.skillShare && (!best || matching < best.matching)) best = { key: k, value: v, matching, pool: scores.length };
      }
      return best ? [{ ...r, kind: "skill" as const, skill: best }] : [];
    }).sort((a, b) => a.skill.matching - b.skill.matching || b.gs - a.gs || a.p.line.playerId.localeCompare(b.p.line.playerId));
    qualified.push(...extra.slice(0, FEATURED_RULE.maxCards - qualified.length));
  }
  const chosen = qualified.length ? qualified : [{ ...rows[0], kind: "fallback" as const }];
  return chosen.map((r) => {
    const base = pregameBaseline(s, r.p.line.playerId, date, r.p.line.type, ["pts"]);
    const avg = base.values.pts;
    const delta = base.games >= MIN_BASELINE_GAMES && avg != null && r.p.line.pts != null ? r.p.line.pts - avg : null;
    const series = (seasonIndex(s).linesByPlayer.get(r.p.line.playerId) ?? [])
      .filter((l) => l.type === r.p.line.type && l.date <= date)
      .map((l) => ({ gameId: l.gameId, date: l.date, pts: l.pts, current: l.gameId === r.p.line.gameId, oppTeamId: l.oppTeamId ?? null, home: l.home ?? null }));
    return { kind: r.kind!, skill: ("skill" in r ? r.skill : null) ?? null, performance: r.p, gameScore: r.gs, percentile: r.percentile, higher: r.higher, standout: r.standout, pool: scores.length, baseline: base, delta, series };
  });
}

const fmtInt = (x: number) => x.toLocaleString("en-US");

/**
 * One rounding for every featured figure (owner, Dec 28: Maxey showed "Top 0.4%" beside "Only 31 of 10,526 earned a
 * higher rating"). His rank is higher + 1 (ties share the rank), so his share of the season is (higher + 1) / pool:
 * 32 / 10,526 = 0.30% -> "Top 0.3%". Under 10% it has one decimal (at least 0.1%), so rounding moves it by 0.05
 * points at most (a whole number would turn 1.33% into "Top 1%"); from 10% a whole number. "Better than"
 * is its complement ("99.7%"), so the takeaway, the tag and the exact rules agree. Display only: selection still uses
 * the stored percentile and FEATURED_RULE, unchanged.
 */
function topShareValue(f: Pick<FeaturedStory, "higher" | "pool">): number {
  const r = (100 * (f.higher + 1)) / Math.max(1, f.pool);
  return r < 10 ? Math.max(0.1, Math.round(r * 10) / 10) : Math.round(r);
}
export function featuredTopShare(f: Pick<FeaturedStory, "higher" | "pool">): string {
  const v = topShareValue(f);
  return v < 10 ? `${v.toFixed(1)}%` : `${v}%`;
}
/** "higher than 99.7% of": the complement of featuredTopShare. */
function percentText(f: Pick<FeaturedStory, "higher" | "pool">): string {
  const v = topShareValue(f);
  return v < 10 ? `${(100 - v).toFixed(1)}%` : `${100 - v}%`;
}

/** The rare-skill wording: the line itself ("22 rebounds", "9 steals and blocks", "21.4 points over par"). */
export function skillLine(k: FeaturedSkill): string {
  if (k.key === "reb") return `${k.value} rebound${k.value === 1 ? "" : "s"}`;
  if (k.key === "ast") return `${k.value} assist${k.value === 1 ? "" : "s"}`;
  if (k.key === "stocks") return `${k.value} steals and blocks combined`;
  return `${k.value.toFixed(1)} points more than league-average shooting would score on his shots`;
}
/**
 * The card headline's verb and number: "<surname> scores 53" for every Game Score pick (unchanged), and for a
 * rare-skill card the stat that earned it ("Tshiebwe grabs 22", "Nembhard dishes 23", "Wembanyama blocks & steals 10").
 */
export function featuredHeadline(f: Pick<FeaturedStory, "kind" | "skill" | "performance">): { verb: string; value: number | null } {
  const k = f.kind === "skill" ? f.skill : null;
  if (k?.key === "reb") return { verb: "grabs", value: k.value };
  if (k?.key === "ast") return { verb: "dishes", value: k.value };
  if (k?.key === "stocks") return { verb: "blocks & steals", value: k.value };
  return { verb: "scores", value: f.performance.line.pts };
}
const SKILL_TAG: Record<SkillKey, string> = { reb: "Rare rebounding night", ast: "Rare playmaking night", stocks: "Rare defensive night", efficiency: "Rare efficient-scoring night" };
const SKILL_NOUN: Record<SkillKey, string> = { reb: "rebounding", ast: "playmaking", stocks: "defensive", efficiency: "efficient-scoring" };
const skillRarity = (k: FeaturedSkill) => (k.matching === 1 ? `The season's only performance with at least ${skillLine(k)}.` : `Only ${fmtInt(k.matching)} of the season's ${fmtInt(k.pool)} performances reached at least ${skillLine(k)}.`);

/** Plain one-line description of Game Score for "What made this special?" (owner, Dec 16; exact rules sit below it). */
export const GAME_SCORE_PLAIN = "We use Game Score to rate a player's whole game: scoring, rebounds, assists, steals and blocks, minus missed shots, turnovers and fouls.";

export interface FeaturedInsight {
  figure: string;
  label: string;
  kind: "pick" | "rarity" | "rating" | "context";
}

/**
 * "What made this special?" figures, led by the rule that actually selected the card (owner, Dec 16). Display only:
 * the selection rules, counts and percentiles are unchanged.
 *  - fallback (nobody met the usual requirements): "Best of the night", never a season-wide share as the reason;
 *  - exceptional (rule A): "Top X%" (or "#1") of the season's performances;
 *  - rare (rule B): "Only N" with the stat line, plus "Top X%", because both requirements were met.
 * Points above his average is added last as context, never as a reason.
 */
export function featuredInsights(f: FeaturedStory): FeaturedInsight[] {
  const out: FeaturedInsight[] = [];
  if (f.kind === "skill" && f.skill) {
    const m = f.skill.matching;
    out.push({ figure: m === 1 ? "Only one" : `Only ${fmtInt(m)}`, label: `${m === 1 ? "performance" : "performances"} this season reached at least ${skillLine(f.skill)}.`, kind: "rarity" });
  } else if (f.kind === "fallback") {
    out.push({ figure: "Best of the night", label: f.higher === 0 ? "Highest overall game rating tonight, and the season's best so far." : "Highest overall game rating tonight.", kind: "pick" });
  } else if (f.kind === "rare" && f.standout) {
    const m = f.standout.matching;
    out.push({ figure: m === 1 ? "Only one" : `Only ${fmtInt(m)}`, label: `${m === 1 ? "performance" : "performances"} this season recorded at least ${standoutReachedList(f.standout)}.`, kind: "rarity" });
    out.push(f.higher === 0
      ? { figure: "#1", label: "Overall game rating this season so far.", kind: "rating" }
      : { figure: `Top ${featuredTopShare(f)}`, label: "Overall game rating this season.", kind: "rating" });
  } else {
    out.push(f.higher === 0
      ? { figure: "#1", label: "The season's highest-rated performance so far.", kind: "rating" }
      : { figure: `Top ${featuredTopShare(f)}`, label: "One of the season's highest-rated performances.", kind: "rating" });
  }
  if (f.delta != null && f.delta > 0 && f.baseline.values.pts != null)
    out.push({ figure: `+${f.delta.toFixed(1)} PTS`, label: "Above his scoring average entering the game.", kind: "context" });
  return out;
}

/** The reason the card qualified, as a short visible tag (Dec 28 brief, "What made this special"): the rule that chose
 *  it, nothing else. Rule B names both requirements; points above his average never appears here (context only). */
export function featuredReasonTag(f: FeaturedStory): string {
  if (f.kind === "fallback") return "Best of the night";
  if (f.kind === "skill" && f.skill) return SKILL_TAG[f.skill.key];
  const top = f.higher === 0 ? "#1 this season so far" : `Top ${featuredTopShare(f)} this season`;
  if (f.kind === "rare" && f.standout) return `Rare stat line + ${f.higher === 0 ? "#1 this season so far" : `top ${featuredTopShare(f)} this season`}`;
  return top;
}

/** Why the card was chosen, in one plain sentence under the figures (rule B says both requirements were met). */
export function featuredReasonLine(f: FeaturedStory): string | null {
  if (f.kind === "rare") return "Featured for both: a rare stat line and one of the season's top-rated games.";
  if (f.kind === "skill" && f.skill) return `Featured for a rare ${SKILL_NOUN[f.skill.key]} line, not for its overall rating.`;
  if (f.kind === "fallback") return f.pool < FEATURED_RULE.minPool ? "Early in the season, the night's best game is featured." : "Nobody met the usual featuring requirements tonight, so the night's best game is featured.";
  return null;
}

/** The rare-line wording shared by the takeaway and the insight tile ("35 points and 11 assists"). */
export function standoutReachedList(s: StandoutPerformance): string {
  const parts = s.reached.map((r) => `${r.value} ${CATEGORY_WORD[r.key][r.value === 1 ? 0 : 1]}`);
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * Why a card is featured, built only from its own numbers (display text). Rule B adds the Standout rarity count;
 * a fallback says it is the night's highest Game Score, and early in the season says why only one card is shown.
 */
export function featuredWhy(f: FeaturedStory): string {
  const gs = `Game Score ${f.gameScore.toFixed(1)}`;
  if (f.kind === "skill" && f.skill) {
    const k = f.skill;
    return `${skillRarity(k)} Lines reached by at most 0.1% of the season's games can fill a featured slot left open by the overall rating.${k.key === "efficiency" ? " Points over par compare his points with what the season's league scoring per shooting attempt would give on the same attempts." : ""} ${gs}.`;
  }
  if (f.kind === "fallback") {
    return f.pool < FEATURED_RULE.minPool
      ? `${gs}, the night's highest. Early in the season one performance is featured until there are enough games to compare.`
      : `${gs}, the night's highest. Nobody met the usual featuring requirements tonight.`;
  }
  const base = `${gs}, higher than ${percentText(f)} of this season's ${fmtInt(f.pool)} player games.`;
  if (f.kind === "rare" && f.standout) {
    const parts = f.standout.reached.map((r) => `${r.value} ${CATEGORY_WORD[r.key][r.value === 1 ? 0 : 1]}`);
    const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
    const m = f.standout.matching;
    return `${base} ${m === 1 ? `It was the only player game this season to reach ${list}.` : `Only ${fmtInt(m)} player games this season recorded at least ${list}.`}`;
  }
  return base;
}

/**
 * The one-line takeaway on a compact featured card, in plain words from the selection's own counts (display text).
 * Game Score itself is named only in "Why featured?" (featuredWhy).
 */
export function featuredTakeaway(f: FeaturedStory): string {
  // Rule B needs both parts (a rare line AND a top-2.5% Game Score), so its takeaway states both.
  if (f.kind === "rare" && f.standout) {
    const parts = f.standout.reached.map((r) => `${r.value} ${CATEGORY_WORD[r.key][r.value === 1 ? 0 : 1]}`);
    const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
    const m = f.standout.matching;
    const rare = m === 1 ? `The season's only performance with ${list}.` : `Only ${fmtInt(m)} performances this season recorded at least ${list}.`;
    return `${rare} Overall, better than ${percentText(f)} of the season's performances.`;
  }
  if (f.kind === "skill" && f.skill) return skillRarity(f.skill);
  if (f.kind === "exceptional") {
    if (f.higher === 0) return `The best performance of the season so far, out of ${fmtInt(f.pool)}.`;
    return `Only ${f.higher === 1 ? "one" : fmtInt(f.higher)} of the season's ${fmtInt(f.pool)} performances earned a higher overall rating.`;
  }
  // The night's best (fallback): the intro above already says so (owner, Dec 29: it was said three times), so the card
  // adds a line only when it says something new.
  return f.higher === 0 ? "Also the season's best performance so far." : "";
}

/**
 * The one-line intro above the featured cards, true to the rules that chose tonight's cards: all-around games only
 * when every card qualified on Game Score alone (rule A or the fallback); rare stat lines named when any card is rule B.
 */
export function featuredIntro(stories: FeaturedStory[], incomplete: boolean): string {
  const n = stories.length;
  const soFar = incomplete ? " so far" : "";
  // Owner, Dec 30: Game Score picks are "top box-score performances", not "all-around" games (scoring is most of it).
  const rare = stories.some((f) => f.kind === "rare");
  const skills = [...new Set(stories.flatMap((f) => (f.kind === "skill" && f.skill ? [SKILL_NOUN[f.skill.key]] : [])))];
  const skillList = skills.length === 1 ? skills[0] : `${skills.slice(0, -1).join(", ")} and ${skills[skills.length - 1]}`;
  if (n === 1) {
    if (skills.length) return `The night’s standout game${soFar}: a rare ${skillList} line.`;
    return rare ? `The night’s most impressive game${soFar}: a top box-score performance with a rare stat line.` : `The night’s top box-score performance${soFar}.`;
  }
  if (skills.length) {
    const lead = stories.some((f) => f.kind === "exceptional" || f.kind === "rare") ? "top box-score performances and " : "";
    return `The night’s ${n} standout games${soFar}: ${lead}rare ${skillList} lines.`;
  }
  return rare
    ? `The night’s ${n} most impressive games${soFar}, top box-score performances or a rare stat line, strongest first.`
    : `The night’s ${n} top box-score performances${soFar}, strongest first.`;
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
