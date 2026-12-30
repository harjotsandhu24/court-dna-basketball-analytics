import type { MatchView } from "@/lib/gameMatch/live";
import { matchStrength, NOT_CLOSE_SHORT, STRENGTH_LABEL } from "@/lib/gameMatch/strength";
import { surname } from "@/lib/names";
import { teamColors } from "@/lib/teamColors";
import { featuredPerformances, featuredReasonTag, scheduleDates, slateProgress, type FeaturedStory } from "./derive";
import type { LiveSeason } from "./types";
import { teamView } from "./view";

/**
 * The DNA Daily featured-performance feed (owner, Dec 29, 2026): a small read-only summary of the latest COMPLETED
 * night's lead featured performance, for the portfolio thumbnail. It reuses DNA Daily's own selection (featuredPerformances,
 * the lead story is the first card) and never recomputes or re-ranks anything. "Completed" means every competitive game
 * that night is final with its box score in, so the feed never shows a provisional pick that may still change.
 */
export const FEATURED_FEED_VERSION = 1;

export interface FeaturedFeed {
  version: number;
  /** League date (US Eastern) of the night. */
  date: string;
  kind: FeaturedStory["kind"];
  /** e.g. "#1 this season so far", "Rare stat line + top 0.4% this season", "Best of the night". */
  reasonTag: string;
  player: { name: string; surname: string; nbaId: string; team: string; colors: [string, string] };
  /** A studio cut-out headshot URL (NBA/ESPN), or null: draw no portrait rather than a mismatched photo. */
  portrait: string | null;
  line: { pts: number; reb: number | null; ast: number | null; stl: number | null; blk: number | null };
  game: { id: string; opponent: string; home: boolean; teamScore: number | null; oppScore: number | null; result: "win" | "loss" | null };
  /** The completed season this game looked most like, when DNA Daily shows one; null otherwise. */
  /**
   * The completed season this game looked most like, when DNA Daily shows one; null otherwise. `id`, `colors` and
   * `portrait` were added Dec 29 for the portfolio thumbnail (additive; version unchanged). `portrait` is a studio
   * cut-out chosen by the same headshot ranking as the site, or null.
   */
  playedLike: null | { id: string; name: string; seasonLabel: string; team: string; colors: [string, string]; portrait: string | null; percentile: number | null; strength: string; close: boolean };
  /** Absolute links on COURT DNA. */
  links: { daily: string; game: string };
}

/** The latest date on or before `today` whose slate is complete and has a featured performance. */
export function latestCompletedNight(s: LiveSeason, today: string): string | null {
  const dates = scheduleDates(s).filter((d) => d <= today).reverse();
  for (const d of dates) {
    const p = slateProgress(s, d);
    if (p.total === 0 || p.final < p.total) continue;
    if (featuredPerformances(s, d).length > 0) return d;
  }
  return null;
}

export function buildFeaturedFeed(
  s: LiveSeason,
  date: string,
  story: FeaturedStory,
  opts: { name: string; portrait: string | null; match: MatchView | null; site: string; matchPortrait?: (id: string, team: string) => string | null },
): FeaturedFeed {
  const sp = story.performance;
  const team = teamView(s.teams, sp.line.teamId);
  const opp = teamView(s.teams, sp.line.oppTeamId);
  const home = sp.game.homeTeamId === sp.line.teamId;
  const mine = home ? sp.game.homeScore : sp.game.awayScore;
  const theirs = home ? sp.game.awayScore : sp.game.homeScore;
  const m = opts.match && (opts.match.status === "ok" || opts.match.status === "nearest") ? opts.match.matches[0] : null;
  const weak = opts.match?.status === "nearest";
  const strength = m?.resemblance != null ? matchStrength(m.resemblance) : null;
  return {
    version: FEATURED_FEED_VERSION,
    date,
    kind: story.kind,
    reasonTag: featuredReasonTag(story),
    player: { name: opts.name, surname: surname(opts.name), nbaId: sp.line.playerId, team: team.abbrev, colors: teamColors(team.abbrev) },
    portrait: opts.portrait,
    line: { pts: sp.line.pts ?? 0, reb: sp.line.reb ?? null, ast: sp.line.ast ?? null, stl: sp.line.stl ?? null, blk: sp.line.blk ?? null },
    game: {
      id: sp.game.id,
      opponent: opp.abbrev,
      home,
      teamScore: mine ?? null,
      oppScore: theirs ?? null,
      result: mine == null || theirs == null ? null : mine > theirs ? "win" : "loss",
    },
    playedLike: m
      ? { id: m.id, name: m.name, seasonLabel: m.seasonLabel, team: m.team, colors: teamColors(m.team), portrait: opts.matchPortrait?.(m.id, m.team) ?? null, percentile: m.resemblance, strength: weak ? NOT_CLOSE_SHORT : strength ? STRENGTH_LABEL[strength] : NOT_CLOSE_SHORT, close: !weak }
      : null,
    links: { daily: `${opts.site}/daily/${date}`, game: `${opts.site}/game/${sp.game.id}?player=${sp.line.playerId}` },
  };
}
