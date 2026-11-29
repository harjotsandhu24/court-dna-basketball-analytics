import "server-only";
import { getLiveSeason } from "./snapshot";
import type { AssembledSeason } from "./assemble";
import { LiveDataError, type LiveUnavailableReason } from "./types";
import { rethrowFrameworkSignal } from "./sources/llimllib";

/** Live pages regenerate at most every 15 minutes; the source itself publishes every 30 minutes overnight. */
export const LIVE_REVALIDATE_SECONDS = 900;

export type LoadResult = { ok: true; season: AssembledSeason } | { ok: false; reason: LiveUnavailableReason; message: string };

function isBuildPhase(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * Loads the season for a page. During `next build` a failure renders the explicit unavailable state (so a
 * source outage can't fail a deploy). At request time it rethrows, so an incremental regeneration that fails
 * keeps the last good page instead of replacing it; a first-ever failure reaches the route's error boundary,
 * which shows the same unavailable state with a retry. "disabled" and "offseason" are states, not failures.
 */
export async function loadLive(season?: number): Promise<LoadResult> {
  try {
    return { ok: true, season: await getLiveSeason(season) };
  } catch (e) {
    rethrowFrameworkSignal(e);
    const reason: LiveUnavailableReason = e instanceof LiveDataError ? e.reason : "source_unreachable";
    const message = e instanceof Error ? e.message : String(e);
    if (reason === "disabled" || reason === "offseason" || isBuildPhase()) {
      if (reason !== "disabled") console.warn(`[live] ${reason}: ${message}`);
      return { ok: false, reason, message };
    }
    console.error(`[live] ${reason}: ${message}`);
    throw e;
  }
}

export const UNAVAILABLE_COPY: Record<LiveUnavailableReason, { title: string; body: string }> = {
  disabled: { title: "Current-season data is off", body: "This deployment has current-season data turned off. The historical tools below work as usual." },
  offseason: { title: "No games this season yet", body: "The new season's schedule hasn't been published by the data source yet." },
  source_unreachable: { title: "Scores are temporarily unavailable", body: "COURT DNA couldn't reach its data source. The last good edition is kept when there is one; this page will try again shortly." },
  rate_limited: { title: "Scores are temporarily unavailable", body: "The data source asked us to slow down. This page will try again shortly." },
  schema_changed: { title: "Scores are paused for a data check", body: "The data source changed its format, so current-season pages are paused rather than shown incorrectly." },
  invalid_payload: { title: "Scores are paused for a data check", body: "The latest data from the source didn't pass validation, so it isn't shown." },
};
