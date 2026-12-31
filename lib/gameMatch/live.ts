import "server-only";
import { NO_CONVINCING_MATCH } from "./strength";
/**
 * Daily DNA Match on live data: turns a verified box score from the current season into the model's input, runs the
 * game-to-season match and returns a small, serializable view for the pages.
 *
 * Caching and freshness:
 *  - The result is cached in Next.js's Data Cache under (model version, game id, player id, data revision), where the
 *    data revision is a hash of the exact box-score numbers used (player, team, opponent). A corrected box score is a
 *    new revision, so it gets a new result; an unchanged one is never recomputed; and a result can never be served for
 *    a different game or player, because both are part of the key.
 *  - If the source is down, the pages keep their last regenerated version (ISR), which carries the last verified match.
 *  - Nothing is fabricated: no box score, an incomplete one or too small a sample -> no match, and the page says so.
 */
import { unstable_cache } from "next/cache";
import poolJson from "./pool.json";
import { ALT_Z, candidatesFrom, distance, featureRows, gameProfile, gapStandardError, matchGame, poolExtremes, reasons, styleResemblance, surname, whyThisMatch, GAME_MATCH_MODEL_VERSION, MAX_DISTANCE, type RankedMatch, type Box, type Candidate, type GameInput, type MatchPoint, type Pool, type WhyMatch } from "./model";
import bridge from "../live/data/historical-bridge.json";
import type { AssembledSeason } from "../live/assemble";
import type { BoxCounts, PlayerGameLine, TeamGameLine } from "../live/types";

const pool = poolJson as unknown as Pool;
let candidatesMemo: Candidate[] | null = null;
const candidates = () => (candidatesMemo ??= candidatesFrom(pool));
let extremesMemo: { max: number[]; min: number[] } | null = null;
const extremes = () => (extremesMemo ??= poolExtremes(candidates()));
const BRIDGE = (bridge as unknown as { map: Record<string, [string, string, string]> }).map;

export interface MatchCard {
  id: string;
  season: number;
  seasonLabel: string;
  team: string;
  name: string;
  archetype: string;
  rank: number;
  distance: number;
  /** Style Resemblance, 0-100 (see styleResemblance in model.ts); null only if the calibration is missing. */
  resemblance: number | null;
  reasons: string[];
  similarities: MatchPoint[];
  differences: MatchPoint[];
  /** Only when nothing is similar outright: the nearest measures in plain numbers (within 25%). */
  closest: MatchPoint[];
  rows: ReturnType<typeof featureRows>;
  /** "Why this match?" (gsr-8): shared tendencies, close numbers, meaningful differences, shares of the distance. */
  why: WhyMatch;
  /**
   * The next closest distinct player after this one, with whether it is a near-tie: within ALT_Z (0.5) standard errors
   * of the gap, i.e. inside what one game can measure. Null when there is no other candidate.
   */
  next: { name: string; seasonLabel: string; resemblance: number | null; nearTie: boolean } | null;
}

export type MatchView =
  | { status: "ok"; version: string; revision: string; gameId: string; playerId: string; pool: number; matches: MatchCard[]; nextExcluded: { distance: number; rank: number } | null }
  // Eligible game, but even the closest season is past the quality bound (MAX_DISTANCE): that one season, shown only as
  // "closest historical season, not a close match". Never alternatives.
  | { status: "nearest"; version: string; revision: string; gameId: string; playerId: string; pool: number; matches: [MatchCard]; maxDistance: number }
  | { status: "ineligible"; version: string; gameId: string; playerId: string; reason: string }
  | { status: "unavailable"; version: string; gameId: string; playerId: string; reason: string };

const KEYS = ["min", "pts", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "oreb", "dreb", "reb", "ast", "tov", "stl", "blk"] as const;

/** A complete box line, or null when any counting stat is missing (never silently zero). */
function toBox(l: BoxCounts, teamMinutes = false): Box | null {
  const b = {} as Box;
  for (const k of KEYS) {
    const v = l[k];
    if (v == null || !Number.isFinite(v)) return null;
    b[k] = v;
  }
  // The NBA's team logs record game minutes (48, 53...); the model wants team player-minutes (5x).
  if (teamMinutes && b.min < 100) b.min *= 5;
  return b;
}

export function gameInputFor(s: AssembledSeason, line: PlayerGameLine): { input: GameInput } | { reason: string } {
  if (s.incompleteGames.has(line.gameId)) return { reason: "box score does not reconcile yet" };
  const team = s.teamLines.find((t: TeamGameLine) => t.gameId === line.gameId && t.teamId === line.teamId);
  const opp = s.teamLines.find((t: TeamGameLine) => t.gameId === line.gameId && t.teamId !== line.teamId);
  if (!team || !opp) return { reason: "team box score missing" };
  const p = toBox(line);
  const t = toBox(team, true);
  const o = toBox(opp, true);
  if (!p || !t || !o) return { reason: "box score incomplete" };
  return { input: { player: p, team: t, opp: o } };
}

function revisionOf(input: GameInput): string {
  const s = JSON.stringify([input.player, input.team, input.opp]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

const label = (season: number) => `${season - 1}-${String(season).slice(-2)}`;

/** Pure computation (exported for tests and the QA replay). */
export function computeMatchView(input: GameInput, gameId: string, playerId: string, excludeHistoricalId: string | null, playerName = "This game", season?: number): MatchView {
  const prof = gameProfile(input, pool, undefined, season);
  if (!prof.eligible) {
    const why: Record<string, string> = { minutes: "fewer than 20 minutes", plays: "too few shots, free throws and turnovers", attempts: "too few field-goal attempts", team_context: "team box score incomplete" };
    return { status: "ineligible", version: GAME_MATCH_MODEL_VERSION, gameId, playerId, reason: why[prof.reason] ?? prof.reason };
  }
  // Alternatives only when genuinely tied with the closest season (owner, Dec 30): within ALT_Z (0.25) standard errors.
  const res = matchGame(prof, candidates(), { excludePlayerId: excludeHistoricalId, alternatives: "discovery", nearTie: true, altZ: ALT_Z });
  // Each card's runner-up: the next distinct player in the full ordering (one closest season per player).
  const bestBy = new Map<string, { candidate: Candidate; distance: number }>();
  for (const c of candidates()) {
    if (c.playerId === excludeHistoricalId) continue;
    const d = distance(prof, c);
    const b = bestBy.get(c.playerId);
    if (!b || d < b.distance) bestBy.set(c.playerId, { candidate: c, distance: d });
  }
  const order = [...bestBy.values()].sort((a, b) => a.distance - b.distance).slice(0, 6);
  const nextOf = (m: RankedMatch) => {
    const i = order.findIndex((x) => x.candidate.playerId === m.candidate.playerId);
    const n = i >= 0 ? order[i + 1] : undefined;
    if (!n) return null;
    return { name: n.candidate.name, seasonLabel: label(n.candidate.season), resemblance: styleResemblance(n.distance), nearTie: n.distance - m.distance <= ALT_Z * gapStandardError(prof, m.candidate, n.candidate) };
  };
  const seasonName = (m: RankedMatch) => surname(m.candidate.name);
  const card = (m: RankedMatch): MatchCard => {
    const why = whyThisMatch(prof, m.candidate, extremes(), { game: playerName, season: seasonName(m) });
    return {
    id: m.candidate.playerId,
    season: m.candidate.season,
    seasonLabel: label(m.candidate.season),
    team: m.candidate.team,
    name: m.candidate.name,
    archetype: m.candidate.archetype,
    rank: m.rank,
    distance: Math.round(m.distance * 1000) / 1000,
    resemblance: styleResemblance(m.distance),
    reasons: reasons(prof, m.candidate),
    // The card lines come from the same explanation (one model, one wording): tendencies and close numbers in common,
    // the differences that carry the distance.
    similarities: [...why.tendencies, ...why.close].map((r): MatchPoint => ({ feature: r.feature, text: why.tendencies.includes(r) ? r.note : `Similar ${r.label.toLowerCase()}`, game: r.game, season: r.season })),
    differences: why.differences.map((r): MatchPoint => ({ feature: r.feature, text: r.note, game: r.game, season: r.season })),
    closest: [],
    rows: featureRows(prof, m.candidate),
    why,
    next: nextOf(m),
    };
  };
  if (res.matches.length === 0) {
    if (!res.nearest) return { status: "ineligible", version: GAME_MATCH_MODEL_VERSION, gameId, playerId, reason: NO_CONVINCING_MATCH };
    return { status: "nearest", version: GAME_MATCH_MODEL_VERSION, revision: revisionOf(input), gameId, playerId, pool: res.pool, matches: [card(res.nearest)], maxDistance: MAX_DISTANCE };
  }
  return {
    status: "ok",
    version: GAME_MATCH_MODEL_VERSION,
    revision: revisionOf(input),
    gameId,
    playerId,
    pool: res.pool,
    nextExcluded: res.nextExcluded,
    matches: res.matches.map(card),
  };
}

/** The match for one player's line in one game, cached per (version, game, player, data revision). */
export async function liveGameMatch(s: AssembledSeason, line: PlayerGameLine): Promise<MatchView> {
  const last = surname(s.players?.get(line.playerId)?.name ?? "He");
  const got = gameInputFor(s, line);
  if ("reason" in got) return { status: "unavailable", version: GAME_MATCH_MODEL_VERSION, gameId: line.gameId, playerId: line.playerId, reason: got.reason };
  const rev = revisionOf(got.input);
  const exclude = BRIDGE[line.playerId]?.[0] ?? null;
  const run = unstable_cache(async () => computeMatchView(got.input, line.gameId, line.playerId, exclude, last, s.season), ["game-match", GAME_MATCH_MODEL_VERSION, "view-neartie-3", line.gameId, line.playerId, rev], { revalidate: false, tags: ["game-match"] });
  try {
    return await run();
  } catch {
    // Outside a request (tests, scripts) there is no Data Cache: compute directly.
    return computeMatchView(got.input, line.gameId, line.playerId, exclude, last, s.season);
  }
}
