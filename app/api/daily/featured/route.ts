import { NextResponse } from "next/server";
import { liveGameMatch } from "@/lib/gameMatch/live";
import { leagueDateOf } from "@/lib/live/dates";
import { featuredPerformances } from "@/lib/live/derive";
import { buildFeaturedFeed, latestCompletedNight } from "@/lib/live/featuredFeed";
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

export const revalidate = 900; // matches LIVE_REVALIDATE_SECONDS (segment config must be a literal)

const SITE = (process.env.SITE_URL || "https://courtdna.harjotsandhu.com").replace(/\/$/, "");
const noStore = { "cache-control": "no-store" };

/**
 * DNA Daily's lead featured performance from the latest completed night, as JSON (see lib/live/featuredFeed.ts).
 * Read-only; regenerated at most every 15 minutes. 404 when current-season data is off or no night is complete yet. When the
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
  const cutout = (id: string, t: string) => rankCandidates(id, 400, idx, null, { team: t, shape: "wide" }).find((c) => c.cutout && (c.source === "nba" || c.source === "espn"))?.src ?? null;
  return NextResponse.json(buildFeaturedFeed(s, date, story, { name, portrait: cutout(photoIdFor(line.playerId, name), team), match, site: SITE, matchPortrait: cutout }));
}
