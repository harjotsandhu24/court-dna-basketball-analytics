/**
 * Current-season Style Match inputs: the 12 similarity features, computed from game-level box scores and
 * play-by-play shots with Basketball-Reference's season formulas, because that is what the historical model
 * was built on (analysis/step2 reads Basketball-Reference's Advanced, Per 100 Poss and Player Shooting tables).
 *
 * Pure and source-agnostic: no fetches, no framework imports, so the same code runs in the server, in tests and
 * in the browser validation harness (docs/qa/court-dna-2/style-match/). The data adapter is responsible for
 * passing regular-season games only.
 *
 * Every formula, its source fields and the validation against Basketball-Reference are documented in
 * docs/style-match-current.md.
 */
import { SIMILARITY_FEATURES } from "../config";

export type Feature = (typeof SIMILARITY_FEATURES)[number];

export interface BoxLine {
  min: number;
  fgm: number;
  fga: number;
  fg3m: number;
  fg3a: number;
  ftm: number;
  fta: number;
  oreb: number;
  dreb: number;
  reb: number;
  ast: number;
  tov: number;
  stl: number;
  blk: number;
  pts: number;
}

export interface PlayerGameRow extends BoxLine {
  playerId: string;
  teamId: string;
  gameId: string;
  /** League date, YYYY-MM-DD. */
  date: string;
}

/** A team's line in one game. `min` is team player-minutes (5 x game minutes), Basketball-Reference's "Tm MP". */
export interface TeamGameRow extends BoxLine {
  teamId: string;
  oppTeamId: string;
  gameId: string;
  date: string;
}

/** One player's field-goal attempts in one game, from the play-by-play. */
export interface ShotGameRow {
  playerId: string;
  gameId: string;
  /** Field-goal attempts in the play-by-play credited to this player. */
  attempts: number;
  /** Attempts with a recorded location. */
  located: number;
  /** Sum of the attempts' distances from the basket, in feet (from the shot coordinates). */
  distanceSum: number;
  /** Attempts less than 3 feet from the basket (Basketball-Reference's "0-3 ft" band). */
  rim: number;
  /** Attempts worth three points. */
  threes: number;
}

export const BOX_KEYS: readonly (keyof BoxLine)[] = ["min", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk", "pts"];

export function emptyBox(): BoxLine {
  return { min: 0, fgm: 0, fga: 0, fg3m: 0, fg3a: 0, ftm: 0, fta: 0, oreb: 0, dreb: 0, reb: 0, ast: 0, tov: 0, stl: 0, blk: 0, pts: 0 };
}

export function addBox(into: BoxLine, line: BoxLine): void {
  for (const k of BOX_KEYS) into[k] += line[k];
}

/**
 * Basketball-Reference's possession estimate for a team and its opponents over the same games (averaged over
 * both sides, so a team's possessions equal its opponents'):
 * 0.5 * ((Tm FGA + 0.4 Tm FTA - 1.07 (Tm ORB / (Tm ORB + Opp DRB)) (Tm FGA - Tm FG) + Tm TOV) + (the same for Opp)).
 */
export function possessions(t: BoxLine, o: BoxLine): number {
  const side = (a: BoxLine, b: BoxLine) => {
    const orbShare = a.oreb + b.dreb > 0 ? a.oreb / (a.oreb + b.dreb) : 0;
    return a.fga + 0.4 * a.fta - 1.07 * orbShare * (a.fga - a.fgm) + a.tov;
  };
  return 0.5 * (side(t, o) + side(o, t));
}

export interface TeamContext {
  team: BoxLine;
  opp: BoxLine;
  games: number;
  poss: number;
}

/** Ratio or null when the denominator is zero or not finite: a missing value is never turned into zero. */
function ratio(num: number, den: number): number | null {
  return den > 0 && Number.isFinite(num) && Number.isFinite(den) ? num / den : null;
}

/**
 * The 10 box-score features for one stint (a player's games for one team) against that team's totals, with
 * Basketball-Reference's formulas. Percentages are on Basketball-Reference's scales: usage, assist, turnover,
 * rebound, steal and block rates in percent (25.3); true shooting, free-throw rate and three-point attempt rate
 * as fractions (0.583). Units don't affect Style Match (features are standardized within a season), but they
 * keep the raw values comparable to the historical tables.
 */
export function boxFeatures(p: BoxLine, ctx: TeamContext): Partial<Record<Feature, number | null>> {
  const { team: t, opp: o, poss } = ctx;
  const teamMinShare = p.min > 0 && t.min > 0 ? t.min / 5 / p.min : null; // (Tm MP / 5) / MP
  const onCourtFgm = t.min > 0 ? (p.min / (t.min / 5)) * t.fgm - p.fgm : 0;
  return {
    pts_per_100_poss: teamMinShare == null ? null : ratio(100 * p.pts * teamMinShare, poss),
    usg_percent: teamMinShare == null ? null : ratio(100 * (p.fga + 0.44 * p.fta + p.tov) * teamMinShare, t.fga + 0.44 * t.fta + t.tov),
    ts_percent: ratio(p.pts, 2 * (p.fga + 0.44 * p.fta)),
    f_tr: ratio(p.fta, p.fga),
    ast_percent: ratio(100 * p.ast, onCourtFgm),
    tov_percent: ratio(100 * p.tov, p.fga + 0.44 * p.fta + p.tov),
    trb_percent: teamMinShare == null ? null : ratio(100 * p.reb * teamMinShare, t.reb + o.reb),
    stl_percent: teamMinShare == null ? null : ratio(100 * p.stl * teamMinShare, poss),
    blk_percent: teamMinShare == null ? null : ratio(100 * p.blk * teamMinShare, o.fga - o.fg3a),
  };
}

export interface Stint {
  teamId: string;
  box: BoxLine;
  games: number;
  first: string;
  last: string;
}

export interface PlayerSeason {
  playerId: string;
  /** Teams in the order the player first appeared for them. */
  stints: Stint[];
  box: BoxLine;
  games: number;
  shots: { attempts: number; located: number; distanceSum: number; rim: number; threes: number };
  /**
   * Model inputs: the features rounded to Basketball-Reference's published precision (PUBLISHED_DECIMALS),
   * because the historical model was built from those published, rounded values.
   */
  features: Record<Feature, number | null>;
  /** The same features before rounding, for diagnostics. */
  exact: Record<Feature, number | null>;
  /** Features that could not be computed, with the reason. */
  missing: Partial<Record<Feature, string>>;
  lastGame: string;
}

export interface SeasonInput {
  playerGames: readonly PlayerGameRow[];
  teamGames: readonly TeamGameRow[];
  shotGames: readonly ShotGameRow[];
  /** Inclusive league date; games after it are ignored. Omit for everything provided. */
  through?: string;
}

export interface SeasonBuild {
  players: Map<string, PlayerSeason>;
  teams: Map<string, TeamContext>;
  /** Games dropped because one side's team line is missing (their player lines are dropped with them). */
  droppedGames: string[];
  duplicateRows: number;
  /** Games included, and the latest included game date. */
  games: number;
  through: string | null;
}

/**
 * Builds every player's season-to-date profile.
 *
 * Traded players: a player who appeared for more than one team gets one canonical profile, like the
 * historical "2TM/3TM" rows. Each team stint's rates are computed against that team's own totals, and the
 * season value is the minutes-weighted average of the stint values (validated against Basketball-Reference's
 * combined rows; see the methodology document).
 */
export function buildSeason(input: SeasonInput): SeasonBuild {
  const through = input.through ?? null;
  const inRange = (d: string) => through == null || d <= through;

  // Team lines, deduplicated by (game, team).
  let duplicateRows = 0;
  const teamLine = new Map<string, TeamGameRow>();
  for (const r of input.teamGames) {
    if (!inRange(r.date)) continue;
    const k = `${r.gameId}|${r.teamId}`;
    if (teamLine.has(k)) {
      duplicateRows++;
      continue;
    }
    teamLine.set(k, r);
  }
  // A game counts only when both teams' lines are present.
  const complete = new Set<string>();
  const dropped = new Set<string>();
  for (const r of teamLine.values()) {
    if (teamLine.has(`${r.gameId}|${r.oppTeamId}`)) complete.add(r.gameId);
    else dropped.add(r.gameId);
  }
  const teams = new Map<string, TeamContext>();
  for (const r of teamLine.values()) {
    if (!complete.has(r.gameId)) continue;
    const opp = teamLine.get(`${r.gameId}|${r.oppTeamId}`)!;
    let c = teams.get(r.teamId);
    if (!c) teams.set(r.teamId, (c = { team: emptyBox(), opp: emptyBox(), games: 0, poss: 0 }));
    addBox(c.team, r);
    addBox(c.opp, opp);
    c.games++;
  }
  for (const c of teams.values()) c.poss = possessions(c.team, c.opp);

  // Player lines, deduplicated by (game, player), only from complete games.
  const seen = new Set<string>();
  const players = new Map<string, PlayerSeason>();
  let lastDate: string | null = null;
  for (const r of input.playerGames) {
    if (!inRange(r.date) || !complete.has(r.gameId)) continue;
    const k = `${r.gameId}|${r.playerId}`;
    if (seen.has(k)) {
      duplicateRows++;
      continue;
    }
    seen.add(k);
    let p = players.get(r.playerId);
    if (!p) {
      p = {
        playerId: r.playerId,
        stints: [],
        box: emptyBox(),
        games: 0,
        shots: { attempts: 0, located: 0, distanceSum: 0, rim: 0, threes: 0 },
        features: {} as Record<Feature, number | null>,
        exact: {} as Record<Feature, number | null>,
        missing: {},
        lastGame: r.date,
      };
      players.set(r.playerId, p);
    }
    let s = p.stints.find((x) => x.teamId === r.teamId);
    if (!s) p.stints.push((s = { teamId: r.teamId, box: emptyBox(), games: 0, first: r.date, last: r.date }));
    addBox(s.box, r);
    addBox(p.box, r);
    s.games++;
    p.games++;
    if (r.date < s.first) s.first = r.date;
    if (r.date > s.last) s.last = r.date;
    if (r.date > p.lastGame) p.lastGame = r.date;
    if (lastDate == null || r.date > lastDate) lastDate = r.date;
  }
  for (const p of players.values()) p.stints.sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0));

  // Play-by-play shots, only for games the player's box score was counted in.
  for (const r of input.shotGames) {
    if (!seen.has(`${r.gameId}|${r.playerId}`)) continue;
    const p = players.get(r.playerId)!;
    p.shots.attempts += r.attempts;
    p.shots.located += r.located;
    p.shots.distanceSum += r.distanceSum;
    p.shots.rim += r.rim;
    p.shots.threes += r.threes;
  }

  for (const p of players.values()) computeFeatures(p, teams);
  return { players, teams, droppedGames: [...dropped].sort(), duplicateRows, games: complete.size, through: lastDate };
}

const BOX_FEATURES: readonly Feature[] = ["pts_per_100_poss", "usg_percent", "ts_percent", "f_tr", "ast_percent", "tov_percent", "trb_percent", "stl_percent", "blk_percent"];
const RATE_ON_TOTALS: ReadonlySet<Feature> = new Set<Feature>(["ts_percent", "f_tr", "tov_percent"]);

function computeFeatures(p: PlayerSeason, teams: Map<string, TeamContext>): void {
  const f = {} as Record<Feature, number | null>;
  const missing: Partial<Record<Feature, string>> = {};
  // Rates that only use the player's own totals are computed on the season totals directly.
  const own = boxFeatures(p.box, { team: emptyBox(), opp: emptyBox(), games: 0, poss: 0 });
  // Team-relative rates: per-stint values, minutes-weighted.
  const perStint = p.stints.map((s) => ({ min: s.box.min, v: boxFeatures(s.box, teams.get(s.teamId)!) }));
  for (const feat of BOX_FEATURES) {
    if (RATE_ON_TOTALS.has(feat)) {
      f[feat] = own[feat] ?? null;
    } else {
      let w = 0;
      let acc = 0;
      let ok = perStint.length > 0;
      for (const s of perStint) {
        const v = s.v[feat];
        if (s.min <= 0) continue;
        if (v == null) {
          ok = false;
          break;
        }
        w += s.min;
        acc += s.min * v;
      }
      f[feat] = ok && w > 0 ? acc / w : null;
    }
    if (f[feat] == null) missing[feat] = "zero denominator";
  }
  // Three-point attempt share uses the box score (3PA / FGA), as Basketball-Reference's shooting table does.
  f.percent_fga_from_x3p_range = ratio(p.box.fg3a, p.box.fga);
  if (f.percent_fga_from_x3p_range == null) missing.percent_fga_from_x3p_range = "no field-goal attempts";
  // Distance features come from the play-by-play.
  f.avg_dist_fga = ratio(p.shots.distanceSum, p.shots.located);
  f.percent_fga_from_x0_3_range = ratio(p.shots.rim, p.shots.located);
  if (p.shots.located === 0) {
    missing.avg_dist_fga = "no located shots";
    missing.percent_fga_from_x0_3_range = "no located shots";
  }
  p.exact = f;
  p.features = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, publish(k as Feature, v)])) as Record<Feature, number | null>;
  p.missing = missing;
}

/**
 * Decimal places Basketball-Reference publishes for each feature, which are the precision of the historical
 * inputs (the Kaggle export of its tables): rates in percent to 0.1, fractions to 0.001, distance to 0.1 ft.
 * Validation showed that rounding the current-season values the same way removes almost all of the
 * remaining difference from the stored historical z-scores (steal rate: median |dz| 0.043 -> 0.0009 for
 * 2025-26), so current and historical profiles are on identical footing.
 */
export const PUBLISHED_DECIMALS: Readonly<Record<Feature, number>> = {
  pts_per_100_poss: 1,
  usg_percent: 1,
  ts_percent: 3,
  f_tr: 3,
  avg_dist_fga: 1,
  percent_fga_from_x0_3_range: 3,
  percent_fga_from_x3p_range: 3,
  ast_percent: 1,
  tov_percent: 1,
  trb_percent: 1,
  stl_percent: 1,
  blk_percent: 1,
};

/** Half-up rounding at the published precision, computed on a scaled integer to avoid binary drift (0.4125 -> 0.413). */
export function publish(feature: Feature, v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  const d = PUBLISHED_DECIMALS[feature];
  const scaled = Number((v * 10 ** d).toPrecision(12));
  return Math.round(scaled) / 10 ** d;
}

/**
 * Minutes as Basketball-Reference publishes them: whole minutes (the season total rounded). Qualification
 * (500 MP) is applied to this value, as the historical pipeline applied it to the published integer.
 * Example: 2025-26 Asa Newell, 499.9 minutes in the NBA's logs, 500 on Basketball-Reference, qualified.
 */
export function publishedMinutes(min: number): number {
  return Math.round(Number(min.toPrecision(12)));
}

/** Share of the player's box-score field-goal attempts that have a recorded shot distance. */
export function shotCoverage(p: PlayerSeason): number | null {
  return ratio(p.shots.located, p.box.fga);
}
