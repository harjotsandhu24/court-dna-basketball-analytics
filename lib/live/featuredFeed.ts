import type { MatchView } from "@/lib/gameMatch/live";
import { matchStrength, NOT_CLOSE_SHORT, playedLikeUnavailable, rarityTier, STRENGTH_LABEL } from "@/lib/gameMatch/strength";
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
  /**
   * The portfolio thumbnail accepts exceptional | rare | fallback (harjot-sandhu-official-portfolio lib/courtDnaFeed.ts),
   * so a rare-skill card (Dec 30) is sent as "rare": it is a rare line, and reasonTag names which ("Rare defensive night").
   */
  kind: Exclude<FeaturedStory["kind"], "skill">;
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
  playedLike: null | ({ id: string; name: string; seasonLabel: string; team: string; colors: [string, string]; percentile: number | null; strength: string; close: boolean; /** Validated rarity tier when not close (owner, Dec 30): "under1in100" | "under1in20". */ rarity: "under1in100" | "under1in20" | null } & FeedPortrait);
  /** When there is no historical season to show: DNA Daily's own wording (e.g. "No past season close enough"); else null. */
  playedLikeNote: string | null;
  /** Absolute links on COURT DNA. */
  links: { daily: string; game: string };
}

/**
 * A portrait for the thumbnail. `portrait` is a studio cut-out, or (with `portraitMask`) a season photo the site draws
 * through its reviewed silhouette mask, placed by its face box (`portraitFace`, fractions of the image, and its
 * width/height `portraitAspect`). All null when no suitable portrait exists.
 */
export interface FeedPortrait {
  portrait: string | null;
  portraitMask: string | null;
  portraitFace: [number, number, number, number] | null;
  portraitAspect: number | null;
}
export const NO_PORTRAIT: FeedPortrait = { portrait: null, portraitMask: null, portraitFace: null, portraitAspect: null };

interface Candidate { src: string; source: string; cutout: boolean; team?: string; teams?: string[]; mask?: string; face?: [number, number, number, number]; aspect?: number; lowRes?: boolean }

/**
 * The thumbnail portrait for a player in a given season, season-appropriate where possible: a cut-out showing that
 * season's team, then a masked photo of that team, then any studio cut-out (usually his current headshot), else none.
 * `candidates` is the site's own ranked list (rankCandidates); `sameTeam` decides team/franchise matches.
 */
export function pickPortrait(candidates: Candidate[], sameTeam: (c: Candidate) => boolean, site: string): FeedPortrait {
  const studio = (c: Candidate) => c.cutout && (c.source === "nba" || c.source === "espn");
  const masked = (c: Candidate) => !c.cutout && !!c.mask && !!c.face && !!c.aspect && !c.lowRes;
  const asFeed = (c: Candidate): FeedPortrait =>
    masked(c) ? { portrait: c.src, portraitMask: new URL(c.mask!, site).href, portraitFace: c.face!, portraitAspect: c.aspect! } : { ...NO_PORTRAIT, portrait: c.src };
  const pick = candidates.find((c) => sameTeam(c) && studio(c)) ?? candidates.find((c) => sameTeam(c) && masked(c)) ?? candidates.find(studio);
  return pick ? asFeed(pick) : NO_PORTRAIT;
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
  opts: { name: string; portrait: string | null; match: MatchView | null; site: string; matchPortrait?: (id: string, team: string) => FeedPortrait },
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
    kind: story.kind === "skill" ? "rare" : story.kind,
    reasonTag: featuredReasonTag(story),
    player: { name: opts.name, surname: surname(opts.name), nbaId: sp.line.playerId, team: team.abbrev, colors: teamColors(team.abbrev) },
    portrait: opts.portrait,
    line: { pts: sp.line.pts as number /* a featured line always has points: its Game Score needs them */, reb: sp.line.reb ?? null, ast: sp.line.ast ?? null, stl: sp.line.stl ?? null, blk: sp.line.blk ?? null },
    game: {
      id: sp.game.id,
      opponent: opp.abbrev,
      home,
      teamScore: mine ?? null,
      oppScore: theirs ?? null,
      result: mine == null || theirs == null ? null : mine > theirs ? "win" : "loss",
    },
    playedLike: m
      ? { id: m.id, name: m.name, seasonLabel: m.seasonLabel, team: m.team, colors: teamColors(m.team), ...(opts.matchPortrait?.(m.id, m.team) ?? NO_PORTRAIT), percentile: m.resemblance, strength: weak ? NOT_CLOSE_SHORT : strength ? STRENGTH_LABEL[strength] : NOT_CLOSE_SHORT, close: !weak, rarity: weak ? rarityTier(m.distance) : null }
      : null,
    playedLikeNote: m ? null : playedLikeUnavailable(opts.match),
    links: { daily: `${opts.site}/daily/${date}`, game: `${opts.site}/game/${sp.game.id}?player=${sp.line.playerId}` },
  };
}
