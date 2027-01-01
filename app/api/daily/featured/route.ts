import { NextResponse } from "next/server";
import { liveGameMatch } from "@/lib/gameMatch/live";
import { leagueDateOf } from "@/lib/live/dates";
import { featuredPerformances } from "@/lib/live/derive";
import { buildFeaturedFeed, latestCompletedNight, pickPortrait } from "@/lib/live/featuredFeed";
import { franchiseKey } from "@/lib/teamLogos";
import { photoIdFor } from "@/lib/live/identity";
import { loadLive } from "@/lib/live/page";
import { liveEnabled } from "@/lib/live/snapshot";
import { teamView } from "@/lib/live/view";
import { buildHeadshotIndex, rankCandidates } from "@/lib/photoManifest";
import ids from "@/public/photos/nba_ids.json";
import shots from "@/public/photos/nba_headshots.json";
import hist from "@/public/photos/historical_headshots.json";
import eras from "@/public/photos/photo_eras.json";
import era from "@/public/photos/era_photos.json";
import masks from "@/public/photos/portrait_masks.json";

export const revalidate = 3600; // Jan 2027 (Hobby budget): hourly; the portfolio thumbnail reads it. Segment config must be a literal.

const SITE = (process.env.SITE_URL || "https://courtdna.harjotsandhu.com").replace(/\/$/, "");
const noStore = { "cache-control": "no-store" };

/**
 * DNA Daily's lead featured performance from the latest completed night, as JSON (see lib/live/featuredFeed.ts).
 * Read-only; regenerated at most hourly (and each morning by the refresh job). 404 when current-season data is off or no night is complete yet. When the
 * source can't be reached the regeneration fails, so the last good feed keeps being served (503 only before any exists).
 */
export async function GET() {
  if (!liveEnabled()) return NextResponse.json({ error: "unavailable", reason: "disabled" }, { status: 404, headers: noStore });
  const live = await loadLive();
  if (!live.ok) {
    // At runtime a thrown error makes Next keep serving the last good cached feed; during the build there is none yet.
    if (live.reason !== "disabled" && process.env.NEXT_PHASE !== "phase-production-build") throw new Error(`featured feed: ${live.reason}`);
    return NextResponse.json({ error: "unavailable", reason: live.reason }, { status: live.reason === "disabled" ? 404 : 503, headers: noStore });
  }
  const s = live.season;
  const date = latestCompletedNight(s, leagueDateOf(new Date()));
  if (!date) return NextResponse.json({ error: "unavailable", reason: "no_completed_night" }, { status: 404, headers: noStore });
  const story = featuredPerformances(s, date)[0];
  const line = story.performance.line;
  const name = s.players.get(line.playerId)?.name ?? `Player ${line.playerId}`;
  const match = await liveGameMatch(s, line).catch(() => null);
  // The same ranked headshot list PlayerPhoto uses; only a studio cut-out is offered, otherwise no portrait.
  const idx = buildHeadshotIndex(ids, shots, hist, eras, era, masks);
  const team = teamView(s.teams, line.teamId).abbrev;
  // Season-appropriate where possible (see pickPortrait), from the same ranked headshot list the site uses.
  const portraitFor = (id: string, t: string, studioOnly = false) => {
    const want = t.toUpperCase();
    const fr = franchiseKey(want);
    const sameTeam = (c: { team?: string; teams?: string[] }) => [c.team, ...(c.teams ?? [])].some((x) => !!x && (x === want || (!!fr && franchiseKey(x) === fr)));
    const ranked = rankCandidates(id, 400, idx, null, { team: t, shape: "wide" });
    return pickPortrait(studioOnly ? ranked.filter((c) => c.cutout) : ranked, sameTeam, SITE);
  };
  // The current player's portrait is a studio cut-out (his season is now); season photos are for past seasons.
  const own = portraitFor(photoIdFor(line.playerId, name), team, true);
  return NextResponse.json(buildFeaturedFeed(s, date, story, { name, portrait: own.portrait, match, site: SITE, matchPortrait: (id, t) => portraitFor(id, t) }));
}
