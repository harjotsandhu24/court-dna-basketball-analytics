import "server-only";
/**
 * Server side of a player's season in progress (Phase A, owner Dec 15, 2026): his box-score lines and located shots,
 * plus the season-wide shooting context (Shooting DNA benchmark and league zone rates), read from the same source as
 * DNA Daily and Game DNA. The season-wide part reads the whole play-by-play once and is held in the shared Data Cache
 * for six hours (like Style Match); a failed refresh keeps the last result. A player-level failure throws, so the
 * route's previous good response stays cached.
 */
import { unstable_cache } from "next/cache";
import { playerLines } from "./derive";
import { playerShotProfile } from "./events";
import { historicalLink, nbaIdFor } from "./identity";
import { getLiveSeason, liveConfig } from "./snapshot";
import * as llimllib from "./sources/llimllib";
import { accumulateShots, benchmarkFrom, leagueShotBaseline, newAccumulator, seasonBaselineFrom, SEASON_SHOT_COLUMNS } from "./seasonShooting";
import { basicFromLines, completeSum, locationsFrom, LIVE_SEASON_VERSION, qualifiedCount, trueShooting, type LiveSeasonPayload } from "./seasonPlayer";
import { packShots } from "./pbp";
import { seasonLabel } from "../config";
import { STYLE_MIN_COHORT } from "../style/season";

const CONTEXT_SECONDS = 6 * 60 * 60;

async function computeContext(season: number) {
  const acc = newAccumulator();
  await llimllib.readSeasonShots(season, SEASON_SHOT_COLUMNS, (rows) => void accumulateShots(rows, acc));
  const s = await getLiveSeason(season);
  // A missing attempt count anywhere withholds the league coverage figure instead of understating it.
  const boxFga = completeSum(s.playerLines.filter((l) => l.type === "regular_season"), "fga");
  const league = leagueShotBaseline(acc, boxFga || null);
  return { bench: benchmarkFrom(acc, season), baseline: seasonBaselineFrom(league) };
}

const cachedContext = unstable_cache(computeContext, ["season-shooting-context", String(LIVE_SEASON_VERSION)], { revalidate: CONTEXT_SECONDS, tags: ["season-shooting"] });

export type LiveSeasonResult = { ok: true; payload: LiveSeasonPayload } | { ok: false; reason: "disabled" | "not_linked" | "no_games" };

/** Season in progress for a COURT DNA player id (only a verified historical link; a name alone never links). */
export async function liveSeasonFor(courtDnaId: string): Promise<LiveSeasonResult> {
  const cfg = liveConfig();
  if (cfg.provider === "off") return { ok: false, reason: "disabled" };
  const nba = nbaIdFor(courtDnaId);
  if (!nba) return { ok: false, reason: "not_linked" };
  const s = await getLiveSeason();
  const link = historicalLink(nba, s.players.get(nba)?.name ?? null);
  if (link.status !== "linked" || link.courtDnaId !== courtDnaId) return { ok: false, reason: "not_linked" };
  const lines = playerLines(s, nba);
  if (!lines.length) return { ok: false, reason: "no_games" };
  const teams: string[] = [];
  for (const l of lines) {
    const ab = s.teams.get(l.teamId)?.abbrev;
    if (ab && teams[teams.length - 1] !== ab) teams.push(ab);
  }
  const shotsOn = cfg.shots && s.capabilities.shots;
  // Shots are compared with the box score only over games whose attempts and makes are both recorded (a missing count
  // is never read as zero); a game without them is left out of both sides.
  const boxed = lines.filter((l) => typeof l.fga === "number" && typeof l.fgm === "number");
  const profile = shotsOn ? await playerShotProfile(s.season, nba, boxed) : null;
  const shots = profile?.shots ?? [];
  const box = { fga: completeSum(boxed, "fga") ?? 0, fgm: completeSum(boxed, "fgm") ?? 0 };
  const locations = locationsFrom(shots, box);
  const packed = packShots(shots);
  let context: Awaited<ReturnType<typeof computeContext>> | null = null;
  if (shotsOn) {
    try {
      context = await cachedContext(s.season);
    } catch (e) {
      llimllib.rethrowFrameworkSignal(e);
      console.error(`[season-shooting] ${String((e as Error)?.message ?? e)}`);
    }
  }
  return {
    ok: true,
    payload: {
      v: LIVE_SEASON_VERSION,
      season: s.season,
      season_label: seasonLabel(s.season),
      courtDnaId,
      nbaId: nba,
      name: link.name,
      team: teams[teams.length - 1] ?? "",
      teams: [...new Set(teams)],
      basic: basicFromLines(lines, s.season, [...new Set(teams)]),
      ts: trueShooting(lines),
      minutes: ((m) => (m == null ? null : Math.round(m)))(completeSum(lines, "min")),
      dataThrough: lines[lines.length - 1].date,
      leagueThrough: s.freshness.dataThrough,
      checkedAt: s.freshness.checkedAt,
      stale: !!s.freshness.stale,
      gate: STYLE_MIN_COHORT,
      qualified: qualifiedCount(s.playerLines.filter((l) => l.type === "regular_season")),
      locations,
      file: { v: 2, player_id: courtDnaId, season: s.season, season_type: "regular", attempts: packed.length / 5, makes: [...packed].filter((_, i) => i % 5 === 4).filter((c) => (c.charCodeAt(0) - 48) & 1).length, s: packed },
      bench: context?.bench ?? null,
      baseline: context?.baseline ?? null,
    },
  };
}
