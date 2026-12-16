/**
 * One player, every view (Phase 2 navigation review, Dec 10). The site's player-focused views, which of them a player
 * has, and the link to each that keeps the player and, where it exists, the season. Shared by the global search (which
 * defaults to the section you're in) and the view strip under every player header. Uses existing routes only.
 */
import { SEASON_MAX, seasonLabel } from "./config";
import { playerSeasonOptions, resolvePlayerSeason } from "./playerSeasons";
import type { PlayersIndexEntry } from "./types";
import { parsePlayerSeasonKey } from "./similarity";
import { surname } from "./names";

/**
 * A two-player comparison carried into another view (?compare=jamesle01_2009,wadedw01_2009), so that view can offer
 * the way back to it (Dec 14 navigation audit). Both sides must be well-formed player-season keys; anything else is
 * ignored.
 */
export type CompareContext = { a: { id: string; season: number }; b: { id: string; season: number }; raw: string };
export function parseCompareContext(raw: string | null | undefined): CompareContext | null {
  const parts = (raw ?? "").split(",");
  if (parts.length !== 2) return null;
  const a = parsePlayerSeasonKey(parts[0]), b = parsePlayerSeasonKey(parts[1]);
  return a && b ? { a, b, raw: `${parts[0]},${parts[1]}` } : null;
}
export function compareContextParam(a: { player_id: string; season: number }, b: { player_id: string; season: number }): string {
  return `${a.player_id}_${a.season},${b.player_id}_${b.season}`;
}
/** "Back to James vs. Wade, 2008-09" (seasons named once when equal; full names when the surnames are the same). */
export function compareBackLabel(ctx: CompareContext, nameA: string, nameB: string): string {
  const same = surname(nameA) === surname(nameB);
  const na = same ? nameA : surname(nameA), nb = same ? nameB : surname(nameB);
  return ctx.a.season === ctx.b.season
    ? `Back to ${na} vs. ${nb}, ${seasonLabel(ctx.a.season)}`
    : `Back to ${na} ${seasonLabel(ctx.a.season)} vs. ${nb} ${seasonLabel(ctx.b.season)}`;
}

export type PlayerView = "dna" | "career" | "shots" | "compare" | "games";
export const VIEW_ORDER: PlayerView[] = ["dna", "career", "shots", "compare", "games"];

export const VIEW_LABEL: Record<PlayerView, string> = {
  dna: "Player DNA",
  career: "Career Explorer",
  shots: "Shot Chart",
  compare: "Compare",
  games: `${seasonLabel(SEASON_MAX + 1)} Games`,
};

/** The section a page belongs to, or null for pages that aren't about one player view (home, map, methodology…). */
export function viewForPath(pathname: string): PlayerView | null {
  if (pathname.startsWith("/career")) return "career";
  if (pathname.startsWith("/player/")) return "dna";
  if (pathname.startsWith("/shots")) return "shots";
  if (pathname.startsWith("/compare")) return "compare";
  if (/^\/players\/[^/]+\/current/.test(pathname) || pathname.startsWith("/game/")) return "games";
  return null;
}

export interface ViewContext {
  /** Current-season pages are on for this deployment. */
  live: boolean;
  /** The page the search was opened from (path and query), for views that keep more than the player. */
  pathname?: string;
  search?: string;
  /** The player the current page is about (view strip pages), to compare against. */
  current?: { id: string; season: number | null } | null;
  /** On a game page: that game's id and the NBA ids of the players in it, with their COURT DNA ids where linked. */
  game?: { id: string; players: Record<string, string> } | null;
  /** On this season's Compare: the two NBA ids in it and, for every player with games this season who has a COURT
   *  DNA history, his COURT DNA id -> NBA id. Search stays in this season's comparison (owner, Dec 10). */
  currentCompare?: { a: string | null; b: string | null; players: Record<string, string> } | null;
}

export type ViewTarget = { ok: true; href: string } | { ok: false; reason: string };

/** Where a view of this player goes, or why it isn't available. `season` is the season asked for, if any. */
export function viewTarget(view: PlayerView, id: string, name: string, entry: Pick<PlayersIndexEntry, "seasons"> | null | undefined, season: number | null, ctx: ViewContext): ViewTarget {
  const seasons = playerSeasonOptions(entry, "profile");
  if (!seasons.length) return { ok: false, reason: `COURT DNA has no seasons for ${name}.` };
  const s = resolvePlayerSeason(seasons, season).season!;
  // The season in progress (owner, Dec 15, 2026: Phase A): Career Explorer and the Shot Chart keep it; each page checks
  // that he has games this season and otherwise opens his latest completed season. Player DNA stays on completed seasons.
  const inProgress = ctx.live && season === SEASON_MAX + 1 && Math.max(...seasons) >= SEASON_MAX - 2;
  switch (view) {
    case "dna":
      return { ok: true, href: `/player/${id}/${s}` };
    case "career":
      return { ok: true, href: `/career/${id}?season=${inProgress ? season : s}` };
    case "shots":
      return { ok: true, href: `/shots?player=${id}&season=${inProgress ? season : s}` };
    case "compare": {
      if (ctx.pathname === "/compare/current" && ctx.currentCompare) {
        // This season's comparison stays this season's: never silently switch to the historical Compare.
        const nba = ctx.currentCompare.players[id];
        if (!nba) return { ok: false, reason: `${name} has no ${seasonLabel(SEASON_MAX + 1)} games, so he can't be added to this season's comparison.` };
        const { a, b } = ctx.currentCompare;
        if (!a) return { ok: true, href: `/compare/current?a=${nba}${b ? `&b=${b}` : ""}` };
        return { ok: true, href: `/compare/current?a=${a}&b=${nba}` };
      }
      return { ok: true, href: compareHref(id, s, ctx) };
    }
    case "games": {
      if (!ctx.live) return { ok: false, reason: `${seasonLabel(SEASON_MAX + 1)} games aren't available on this site.` };
      // In a game: the same game for this player, if he played in it.
      const inGame = ctx.game ? Object.entries(ctx.game.players).find(([, cd]) => cd === id)?.[0] : undefined;
      if (ctx.game && inGame) return { ok: true, href: `/game/${ctx.game.id}?player=${inGame}` };
      if (Math.max(...seasons) !== SEASON_MAX) return { ok: false, reason: `${name} has no ${seasonLabel(SEASON_MAX + 1)} games: his last season in COURT DNA is ${seasonLabel(Math.max(...seasons))}.` };
      return { ok: true, href: `/players/from/${id}` };
    }
  }
}

const KEY_RE = /^[a-z0-9]+_\d{4}$/;

/** Compare keeps what's already there: on Compare, the other player stays; from a player page, that player is the
 *  first side and the searched player the second; otherwise the searched player starts a comparison. */
function compareHref(id: string, season: number, ctx: ViewContext): string {
  const key = `${id}_${season}`;
  const q = new URLSearchParams(ctx.search ?? "");
  if (ctx.pathname === "/compare") {
    const a = q.get("a"), b = q.get("b");
    const okA = a && KEY_RE.test(a), okB = b && KEY_RE.test(b);
    // fill an empty side; with both filled, replace the second
    if (!okA) return `/compare?a=${key}${okB ? `&b=${b}` : ""}`;
    return `/compare?a=${a}&b=${key}`;
  }
  if (ctx.pathname === "/compare/history") {
    // this season vs history: the current player stays, the historical season is replaced
    const a = q.get("a");
    if (a && /^\d+$/.test(a)) return `/compare/history?a=${a}&b=${key}`;
  }
  if (ctx.current && ctx.current.id !== id && ctx.current.season != null) return `/compare?a=${ctx.current.id}_${ctx.current.season}&b=${key}`;
  return `/compare?a=${key}`;
}
